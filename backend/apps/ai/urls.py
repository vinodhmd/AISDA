from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import (
    AIModelViewSet,
    AIProviderConnectionViewSet,
    AIProviderListView,
    AIStatusView,
    AIUsageSummaryView,
    PhaseTopicViewSet,
    UserAIConnectionView,
)

router = DefaultRouter(trailing_slash=True)
router.include_root_view = False
router.register('ai/connections', AIProviderConnectionViewSet, basename='ai-connection')
router.register('ai/models', AIModelViewSet, basename='ai-model')
router.register('me/phase-topics', PhaseTopicViewSet, basename='me-phase-topic')

urlpatterns = [
    path('ai/providers/', AIProviderListView.as_view(), name='ai-providers'),
    path('ai/status/', AIStatusView.as_view(), name='ai-status'),
    path('me/ai-connection/', UserAIConnectionView.as_view(), name='me-ai-connection'),
    path('me/ai-usage/', AIUsageSummaryView.as_view(), name='me-ai-usage'),
    *router.urls,
]
