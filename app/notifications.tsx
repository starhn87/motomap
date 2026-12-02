import { useIsFocused } from 'expo-router';
import NotificationsList from '@/components/activity/NotificationsList';

export default function NotificationsScreen() {
  return <NotificationsList active={useIsFocused()} />;
}
