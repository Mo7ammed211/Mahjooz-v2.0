// ═══════════════════════════════════════════════════
//  محجوز — Firebase Real Configuration
//  Project: mahjooz-b502f
// ═══════════════════════════════════════════════════

const firebaseConfig = {
  apiKey:            "AIzaSyA7ACdMvXQ5xiUIz7QfUbnSA4RcugOdCtM",
  authDomain:        "mahjooz-b502f.firebaseapp.com",
  projectId:         "mahjooz-b502f",
  storageBucket:     "mahjooz-b502f.firebasestorage.app",
  messagingSenderId: "1056495725021",
  appId:             "1:1056495725021:web:33a9b2ba7e96e8e288ae34",
  measurementId:     "G-Y1JYGN8J6K"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);

// Expose globally — app.js uses these directly
window.db   = firebase.firestore();
window.auth = firebase.auth();

// Enable Firestore IndexedDB offline cache for instant repeat loads
try {
  window.db.enablePersistence({ synchronizeTabs: true }).catch(() => {});
} catch (e) {}

// Firebase Cloud Messaging (FCM) - deferred until firebase-messaging.js loads post-render
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/firebase-messaging-sw.js').catch(err => {
      console.log('Service Worker registration failed:', err);
    });
  });
}

window._initFirebaseMessaging = function() {
  if (window._fcmInitialized) return;
  if (typeof firebase === 'undefined' || typeof firebase.messaging !== 'function') return;
  window._fcmInitialized = true;
  try {
    const messaging = firebase.messaging();
    messaging.requestPermission().then(() => {
      console.log('✅ تم السماح بالإشعارات');
      return messaging.getToken();
    }).then(token => {
      if (token) {
        window.fcmToken = token;
        if (firebase.auth().currentUser) {
          firebase.firestore().collection('users').doc(firebase.auth().currentUser.uid)
            .update({ fcmToken: token })
            .catch(err => console.log('Token update error:', err));
        }
      }
    }).catch(err => {
      console.log('Notification permission denied or unavailable:', err);
    });

    messaging.onMessage(payload => {
      const notificationData = {
        title: payload.notification?.title || 'إشعار جديد',
        body: payload.notification?.body || '',
        data: payload.data || {},
      };
      if (window.handleFCMMessage) {
        window.handleFCMMessage(notificationData);
      }
    });
  } catch (e) {
    console.log('Firebase Messaging not supported in this browser');
  }
};

// Firestore FieldValue (used for serverTimestamp in app.js)
window.firebase = firebase;
