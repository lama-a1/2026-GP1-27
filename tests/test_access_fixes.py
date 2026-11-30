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


def test_signed_in_user_stays_on_their_start_page():
    # a signed-in user never sees the login or home page (also with the back button); the start page keeps
    # them there with the back button, and only "sign out" leaves the account
    app.config['TESTING'] = True
    with app.test_client() as client:
        with client.session_transaction() as s:
            s['expert_authenticated'] = True
        for page in ('/', '/login', '/expert/login', '/expert/register'):
            r = client.get(page, headers={'Sec-Fetch-Mode': 'navigate'})
            assert r.status_code == 302 and '/expert/cases' in r.headers['Location'], page
        assert 'siyaqStay' in client.get('/expert/cases').get_data(as_text=True)
        assert 'siyaqStay' not in client.get('/expert/rules').get_data(as_text=True)
        with client.session_transaction() as s:
            assert s.get('expert_authenticated')


def test_signed_in_expert_on_a_party_page_sees_no_session_message():
    # an expert who reaches a party page (e.g. with the back button) goes to the cases page with no
    # "session ended" message, since the session did not end
    app.config['TESTING'] = True
    with app.test_client() as client:
        with client.session_transaction() as s:
            s['expert_authenticated'] = True
        r = client.get('/dashboard')
        assert r.status_code == 302 and '/expert/cases' in r.headers['Location']
        with client.session_transaction() as s:
            assert not s.get('_flashes')


def test_back_button_after_signing_out_goes_home():
    app.config['TESTING'] = True
    with app.test_client() as client:
        with client.session_transaction() as s:
            s['expert_authenticated'] = True
            s['csrf'] = 'tok'
        assert client.post('/expert/logout', data={'csrf_token': 'tok'}).status_code == 302
        # the account pages reopened with the back button lead to the home page
        for page in ('/expert/cases', '/expert/rules', '/dashboard'):
            r = client.get(page)
            assert r.status_code == 302 and r.headers['Location'].endswith('/'), page
        # the login page opens normally
        assert client.get('/expert/login', headers={'Sec-Fetch-Mode': 'navigate'}).status_code == 200


def test_login_answer_lets_the_page_replace_the_login_page_in_history():
    # the page script sends the login form with X-Replace-History and gets the next address as data
    app.config['TESTING'] = True
    name = 'hist' + uuid.uuid4().hex[:8]
    with module.conn() as db:
        db.execute('INSERT INTO authorized_expert(full_name, username, password_hash) VALUES(?,?,?)',
                   ('Test Expert', name, module.generate_password_hash('strong-test-password-123')))
    with app.test_client() as client:
        client.get('/expert/login')
        with client.session_transaction() as s:
            token = s['csrf']
        r = client.post('/expert/login', headers={'X-Replace-History': '1'},
                        data={'csrf_token': token, 'username': name, 'password': 'strong-test-password-123'})
        assert r.status_code == 200 and r.get_json()['location'].endswith('/expert/cases')
        # without the header the form still works the usual way
        with client.session_transaction() as s:
            s['csrf'] = 'tok'
        r = client.post('/expert/logout', data={'csrf_token': 'tok'})
        assert r.status_code == 302


def test_breadcrumbs_show_the_path_to_the_page():
    app.config['TESTING'] = True
    with app.test_client() as client:
        with client.session_transaction() as s:
            s['expert_authenticated'] = True
        page = client.get('/expert/rules').get_data(as_text=True)
        assert 'class="crumbs"' in page and 'aria-current="page">القواعد' in page
        assert 'class="crumbs"' not in client.get('/expert/cases').get_data(as_text=True)


def test_failed_login_redirects_so_going_back_needs_no_resubmission():
    app.config['TESTING'] = True
    with app.test_client() as client:
        client.get('/login')
        with client.session_transaction() as s:
            token = s['csrf']
        r = client.post('/login', data={'csrf_token': token, 'national_id': '1000000000', 'password': 'wrong'})
        assert r.status_code == 302 and '/login' in r.headers['Location']


def test_continue_on_the_edit_page_without_changes_shows_no_update_message():
    app.config['TESTING'] = True
    with module.conn() as db:
        a, _ = factory.make_party(db, 'Party A')
        case_id = factory.make_case(db, a)
        case = db.execute('SELECT * FROM accident_case WHERE case_id=?', (case_id,)).fetchone()
    form = {'csrf_token': 'tok', 'no_injuries': 'yes', 'clear_weather': 'yes', 'two_vehicles': 'yes',
            'accident_type': case['accident_type'], 'accident_date': str(case['accident_date']),
            'accident_time': str(case['accident_time'])[:5], 'location': case['location']}
    with app.test_client() as client:
        with client.session_transaction() as s:
            s['uid'] = a; s['csrf'] = 'tok'
        r = client.post(f'/cases/{case_id}/edit', data=form, follow_redirects=True)
        assert r.status_code == 200 and 'تم تحديث بيانات الحادث' not in r.get_data(as_text=True)
        form['location'] = case['location'] + ' - بجوار المدخل'
        r = client.post(f'/cases/{case_id}/edit', data=form, follow_redirects=True)
        assert 'تم تحديث بيانات الحادث' in r.get_data(as_text=True)


def test_wrong_link_shows_the_arabic_error_page_with_a_way_home():
    app.config['TESTING'] = True
    with app.test_client() as client:
        r = client.get('/no-such-page')
        page = r.get_data(as_text=True)
        assert r.status_code == 404 and 'الصفحة غير موجودة' in page and 'href="/"' in page
        assert client.get('/no-such-page', headers={'Accept': 'application/json'}).status_code == 404


def test_sign_up_refuses_a_birth_year_before_1900_and_an_email_without_a_proper_domain():
    app.config['TESTING'] = True
    with app.test_client() as client:
        client.get('/register')
        with client.session_transaction() as s:
            token = s['csrf']
        r = client.post('/register', data={'csrf_token': token, 'full_name': 'نورة محمد اليوسف', 'birth_date': '0002-11-29',
                                           'national_id': factory.new_national_id(), 'phone': '0551234567',
                                           'email': 'jana@ga,kk.com', 'password': 'abcd1234', 'confirm_password': 'abcd1234'},
                        follow_redirects=True)
        page = r.get_data(as_text=True)
        assert 'سنة الميلاد يجب أن تكون 1900 أو بعدها' in page and 'البريد الإلكتروني غير صالح' in page
