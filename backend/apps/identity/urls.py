from django.urls import path

from .views import CsrfView, LoginView, LogoutView, MeView, PasswordChangeView, PhotoView, ProfileView

urlpatterns = [
    path('auth/csrf/', CsrfView.as_view(), name='auth-csrf'),
    path('auth/login/', LoginView.as_view(), name='auth-login'),
    path('auth/logout/', LogoutView.as_view(), name='auth-logout'),
    path('me/', MeView.as_view(), name='me'),
    path('me/profile/', ProfileView.as_view(), name='me-profile'),
    path('me/password/', PasswordChangeView.as_view(), name='me-password'),
    path('me/photo/', PhotoView.as_view(), name='me-photo'),
]
