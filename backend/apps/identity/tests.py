import shutil
import tempfile

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from .models import PHOTO_MAX_BYTES, AccessLevel, User

JPEG_BYTES = b'\xff\xd8\xff\xe0' + b'\x00' * 64 + b'\xff\xd9'


class AuthApiTests(TestCase):
    def setUp(self):
        self.client = APIClient(enforce_csrf_checks=True)
        self.password = 'S3cure-pass-for-tests'
        self.viewer = User.objects.create_user('v1', password=self.password, access_level=AccessLevel.VIEWER)
        self.admin = User.objects.create_user('a1', password=self.password, access_level=AccessLevel.ADMIN)

    def _login(self, username, password):
        self.client.get('/api/v1/auth/csrf/')
        token = self.client.cookies['csrftoken'].value
        return self.client.post(
            '/api/v1/auth/login/',
            {'username': username, 'password': password},
            format='json',
            HTTP_X_CSRFTOKEN=token,
        )

    def test_me_requires_authentication(self):
        self.assertEqual(self.client.get('/api/v1/me/').status_code, 403)

    def test_login_without_csrf_token_is_rejected(self):
        response = self.client.post('/api/v1/auth/login/', {'username': 'v1', 'password': self.password}, format='json')
        self.assertEqual(response.status_code, 403)

    def test_invalid_credentials(self):
        response = self._login('v1', 'wrong')
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.json()['error']['code'], 'invalid_credentials')

    def test_inactive_user_cannot_login(self):
        self.viewer.is_active = False
        self.viewer.save()
        self.assertEqual(self._login('v1', self.password).status_code, 401)

    def test_viewer_login_returns_read_only_bundle(self):
        response = self._login('v1', self.password)
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body['portal'], 'view')
        self.assertNotIn('password', body)
        self.assertTrue(all(p.endswith('.read') or p == 'report.export' for p in body['permissions']))

    def test_admin_login_routes_to_admin_portal(self):
        body = self._login('a1', self.password).json()
        self.assertEqual(body['portal'], 'admin')
        self.assertIn('platform.users.manage', body['permissions'])

    def test_me_ignores_client_supplied_access_level(self):
        self._login('v1', self.password)
        token = self.client.cookies['csrftoken'].value
        response = self.client.patch('/api/v1/me/', {'access_level': 'admin'}, format='json', HTTP_X_CSRFTOKEN=token)
        self.assertEqual(response.status_code, 405)
        self.viewer.refresh_from_db()
        self.assertEqual(self.viewer.access_level, AccessLevel.VIEWER)

    def test_logout_ends_session(self):
        self._login('v1', self.password)
        token = self.client.cookies['csrftoken'].value
        self.assertEqual(self.client.post('/api/v1/auth/logout/', HTTP_X_CSRFTOKEN=token).status_code, 204)
        self.assertEqual(self.client.get('/api/v1/me/').status_code, 403)


class ProfileApiTests(TestCase):
    def setUp(self):
        self.media_root = tempfile.mkdtemp()
        self.media_override = override_settings(MEDIA_ROOT=self.media_root)
        self.media_override.enable()
        self.client = APIClient(enforce_csrf_checks=True)
        self.password = 'Str0ng-pass-123'
        self.user = User.objects.create_user('p1', password=self.password, access_level=AccessLevel.VIEWER)
        self.client.get('/api/v1/auth/csrf/')
        self.client.post(
            '/api/v1/auth/login/',
            {'username': 'p1', 'password': self.password},
            format='json',
            HTTP_X_CSRFTOKEN=self._token(),
        )

    def tearDown(self):
        self.media_override.disable()
        shutil.rmtree(self.media_root, ignore_errors=True)

    def _token(self):
        return self.client.cookies['csrftoken'].value

    def _upload(self, name, content, content_type='image/jpeg'):
        return self.client.put(
            '/api/v1/me/photo/',
            {'photo': SimpleUploadedFile(name, content, content_type=content_type)},
            format='multipart',
            HTTP_X_CSRFTOKEN=self._token(),
        )

    def test_profile_requires_authentication(self):
        self.assertEqual(APIClient().get('/api/v1/me/profile/').status_code, 403)

    def test_update_profile_details(self):
        response = self.client.patch(
            '/api/v1/me/profile/',
            {'first_name': 'Pat', 'last_name': 'Lee', 'email': 'pat@example.com', 'phone': '+1 (555) 123-4567',
             'address': '1 Main St, Springfield'},
            format='json',
            HTTP_X_CSRFTOKEN=self._token(),
        )
        self.assertEqual(response.status_code, 200)
        self.user.refresh_from_db()
        self.assertEqual((self.user.first_name, self.user.last_name), ('Pat', 'Lee'))
        self.assertEqual(self.user.phone, '+1 (555) 123-4567')
        self.assertEqual(self.user.address, '1 Main St, Springfield')

    def test_profile_rejects_invalid_phone_and_email(self):
        response = self.client.patch(
            '/api/v1/me/profile/',
            {'phone': 'call me', 'email': 'not-an-email'},
            format='json',
            HTTP_X_CSRFTOKEN=self._token(),
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn('phone', response.json())
        self.assertIn('email', response.json())

    def test_profile_update_ignores_privileged_fields(self):
        self.client.patch(
            '/api/v1/me/profile/',
            {'access_level': 'admin', 'username': 'root', 'is_staff': True},
            format='json',
            HTTP_X_CSRFTOKEN=self._token(),
        )
        self.user.refresh_from_db()
        self.assertEqual(self.user.access_level, AccessLevel.VIEWER)
        self.assertEqual(self.user.username, 'p1')
        self.assertFalse(self.user.is_staff)

    def test_change_password_requires_current_password(self):
        response = self.client.post(
            '/api/v1/me/password/',
            {'current_password': 'wrong', 'new_password': 'An0ther-strong-pass'},
            format='json',
            HTTP_X_CSRFTOKEN=self._token(),
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn('current_password', response.json())

    def test_change_password_rejects_weak_password(self):
        response = self.client.post(
            '/api/v1/me/password/',
            {'current_password': self.password, 'new_password': '123'},
            format='json',
            HTTP_X_CSRFTOKEN=self._token(),
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn('new_password', response.json())

    def test_change_password_keeps_session(self):
        response = self.client.post(
            '/api/v1/me/password/',
            {'current_password': self.password, 'new_password': 'An0ther-strong-pass'},
            format='json',
            HTTP_X_CSRFTOKEN=self._token(),
        )
        self.assertEqual(response.status_code, 204)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('An0ther-strong-pass'))
        self.assertEqual(self.client.get('/api/v1/me/').status_code, 200)

    def test_upload_and_fetch_jpeg_photo(self):
        response = self._upload('me.jpg', JPEG_BYTES)
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()['has_photo'])
        photo = self.client.get('/api/v1/me/photo/')
        self.assertEqual(photo.status_code, 200)
        self.assertEqual(photo['Content-Type'], 'image/jpeg')
        self.assertEqual(b''.join(photo.streaming_content), JPEG_BYTES)

    def test_photo_over_2mb_rejected(self):
        content = JPEG_BYTES[:4] + b'\x00' * PHOTO_MAX_BYTES
        response = self._upload('big.jpg', content)
        self.assertEqual(response.status_code, 400)
        self.assertFalse(User.objects.get(pk=self.user.pk).photo)

    def test_non_jpeg_photo_rejected(self):
        png = b'\x89PNG\r\n\x1a\n' + b'\x00' * 32
        self.assertEqual(self._upload('me.png', png, 'image/png').status_code, 400)
        self.assertEqual(self._upload('me.jpg', png).status_code, 400)
        self.assertEqual(self._upload('me.jpg', JPEG_BYTES, 'image/png').status_code, 400)

    def test_delete_photo(self):
        self._upload('me.jpg', JPEG_BYTES)
        self.assertEqual(self.client.delete('/api/v1/me/photo/', HTTP_X_CSRFTOKEN=self._token()).status_code, 204)
        self.assertEqual(self.client.get('/api/v1/me/photo/').status_code, 404)
