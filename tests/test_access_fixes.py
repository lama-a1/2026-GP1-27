# party B cannot download party A's video, and the expert lockout counts both spellings of the username
import os, sys, tempfile, uuid
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ.setdefault('DATABASE_PATH', str(Path(tempfile.gettempdir()) / ('siyaq_test_' + str(os.getpid()) + '.db')))
os.environ.setdefault('SECRET_KEY', 'test-only-secret')
os.environ.setdefault('OTP_MODE', 'demo')
import app as module
from app import app
import factory


def test_party_b_cannot_download_party_a_video():
    app.config['TESTING'] = True
    with module.conn() as db:
        a, _ = factory.make_party(db, 'Party A')
        b, _ = factory.make_party(db, 'Party B')
        case_id = factory.make_case(db, a, b)
        vid = factory.add_video(db, case_id, a, uuid.uuid4().hex + '.mp4')
    with app.test_client() as client:
        with client.session_transaction() as s:
            s['uid'] = b
        assert client.get(f'/videos/{vid}/download').status_code == 403


def test_expert_signs_in_with_one_identifier_only(monkeypatch):
    # the old prefixed form (expert_<name>) is not another way to sign in
    app.config['TESTING'] = True
    monkeypatch.setenv('EXPERT_USERNAME', '')
    name = 'one' + uuid.uuid4().hex[:8]
    with module.conn() as db:
        db.execute('INSERT INTO authorized_expert(full_name, username, password_hash) VALUES(?,?,?)',
                   ('Test Expert', name, module.generate_password_hash('strong-test-password-123')))
    for typed, ok in (('expert_' + name, False), (name, True)):
        with app.test_client() as client:
            client.get('/expert/login')
            with client.session_transaction() as s:
                token = s['csrf']
            r = client.post('/expert/login', data={'csrf_token': token, 'username': typed, 'password': 'strong-test-password-123'})
            assert (r.status_code == 302 and '/expert/cases' in r.headers['Location']) == ok


def test_old_prefixed_expert_name_is_migrated():
    import schema
    name = 'old' + uuid.uuid4().hex[:8]
    with module.conn() as db:
        db.execute('INSERT INTO authorized_expert(full_name, username, password_hash) VALUES(?,?,?)', ('Old', 'expert_' + name, 'x'))
        for st in schema.expert_username_without_prefix():
            db.execute(st)
        assert db.execute('SELECT 1 FROM authorized_expert WHERE username=?', (name,)).fetchone()
        assert not db.execute('SELECT 1 FROM authorized_expert WHERE username=?', ('expert_' + name,)).fetchone()


def test_signed_in_expert_does_not_see_the_party_login_page():
    app.config['TESTING'] = True
    with app.test_client() as client:
        with client.session_transaction() as s:
            s['expert_authenticated'] = True
        r = client.get('/login')
        assert r.status_code == 302 and '/expert/cases' in r.headers['Location']


def test_back_button_after_signing_out_stays_on_home():
    app.config['TESTING'] = True
    with app.test_client() as client:
        with client.session_transaction() as s:
            s['expert_authenticated'] = True
            s['csrf'] = 'tok'
        r = client.post('/expert/logout', data={'csrf_token': 'tok'})
        assert r.status_code == 302
        page = client.get('/').get_data(as_text=True)
        assert 'history.pushState' in page
        assert 'history.pushState' not in client.get('/').get_data(as_text=True)   # only right after signing out
