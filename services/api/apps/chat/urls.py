from django.urls import path

from .views import (ChatMessageDeleteView, ChatMessageForwardView, ConversationsView,
                    MessagesView, UnreadCountView)

urlpatterns = [
    path("conversations/", ConversationsView.as_view(), name="chat-conversations"),
    path("messages/", MessagesView.as_view(), name="chat-messages"),
    path("unread/", UnreadCountView.as_view(), name="chat-unread"),
    path("messages/<int:pk>/", ChatMessageDeleteView.as_view(), name="chat-message-delete"),
    path("messages/<int:pk>/forward/", ChatMessageForwardView.as_view(), name="chat-message-forward"),
]
