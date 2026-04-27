/**
 * 🔔 Firebase Messaging Service Worker
 * ضروري للإشعارات عندما يكون التطبيق مغلقاً
 * يجب أن يكون في جذر الموقع: /firebase-messaging-sw.js
 */

importScripts('https://www.gstatic.com/firebasejs/9.23.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/9.23.0/firebase-messaging-compat.js');

const firebaseConfig = {
    apiKey: "AIzaSyCaEgNFy3jpRJD8qsn4LoeeM7r5HQ1cOMM",
    authDomain: "accounts-system-40031.firebaseapp.com",
    projectId: "accounts-system-40031",
    storageBucket: "accounts-system-40031.firebasestorage.app",
    messagingSenderId: "705918597336",
    appId: "1:705918597336:web:93a2b1e8f98ef687547fad",
    measurementId: "G-93R0RKG7BX"
};

firebase.initializeApp(firebaseConfig);
const messaging = firebase.messaging();

// 📬 معالجة الرسائل الخلفية
// 🔍 ابحث عن الدالة: messaging.onBackgroundMessage
messaging.onBackgroundMessage(payload => {
    console.log('[SW] خلفية:', payload);
    
    const title = payload.notification?.title || 'تنبيه جديد';
    const body = payload.notification?.body || payload.data?.message || 'لديك تحديث';
    const icon = payload.notification?.icon || '/icons/icon-192.png';
    
    let url = '/';
    if(payload.data?.click_action) url = payload.data.click_action;
    else if(payload.data?.branchId) url = `/?view=branch&id=${payload.data.branchId}`;
    
    // ⬇️ ⬇️ ⬇️ هذا هو المكان الذي نعدّله ⬇️ ⬇️ ⬇️
    const options = {
        body, 
        icon, 
        badge: '/icons/icon-192.png',
        tag: 'accounts-notif', 
        renotify: true, 
        requireInteraction: true,  // ✅ هذا السطر موجود أصلاً
         { url, branchId: payload.data?.branchId, type: payload.data?.type },
        // ⬇️ ⬇️ ⬇️ أضف هذا السطر الجديد ⬇️ ⬇️ ⬇️
        actions: [
            { action: 'open', title: '📂 فتح' },
            { action: 'dismiss', title: '❌ إغلاق' }
        ]
    };
    
    self.registration.showNotification(title, options);
});

// 🖱️ نقر على الإشعار
// 🔍 ابحث عن: self.addEventListener('notificationclick', event => {
self.addEventListener('notificationclick', event => {
    const notif = event.notification;
    const action = event.action;  // ← هذا هو زر الذي ضغط عليه المستخدم
    const url = notif.data?.url || '/';
    
    notif.close();
    
    // ⬇️ ⬇️ ⬇️ أضف هذا الكود الجديد ⬇️ ⬇️ ⬇️
    if (action === 'dismiss') {
        // المستخدم ضغط على "إغلاق" - لا تفعل شيئاً
        return;
    }
    
    if (action === 'open' || action === '') {
        // المستخدم ضغط على "فتح" أو على جسم الإشعار
        event.waitUntil(
            clients.matchAll({type:'window',includeUncontrolled:true}).then(ws => {
                for(let w of ws) {
                    if(w.url.includes(url.split('?')[0]) && 'focus' in w) return w.focus();
                }
                if(clients.openWindow) return clients.openWindow(url);
            }).catch(e => console.error('[SW] فتح:', e))
        );
    }
});

self.addEventListener('install', e => { console.log('[SW] تثبيت'); self.skipWaiting(); });
self.addEventListener('activate', e => { console.log('[SW] تفعيل'); e.waitUntil(clients.claim()); });