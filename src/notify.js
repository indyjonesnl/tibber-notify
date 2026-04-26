export function permissionState() {
  if (!('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export async function ensurePermission() {
  if (!('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  return await Notification.requestPermission();
}

export function fire(title, body, tag) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return false;
  new Notification(title, { body, tag, renotify: false });
  return true;
}
