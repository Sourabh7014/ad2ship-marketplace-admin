import { Suspense } from "react";
import { MessagesView } from "@/features/admin/notifications/components/messages-view";

export default function AdminNotificationMessagesPage() {
  return (
    <Suspense fallback={null}>
      <MessagesView />
    </Suspense>
  );
}
