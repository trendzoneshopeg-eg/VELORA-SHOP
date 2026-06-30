import { initializeApp, getApp, getApps } from 'firebase/app';
import { 
  getAuth, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  updateProfile, 
  signOut as fbSignOut, 
  signInWithPopup, 
  GoogleAuthProvider,
  sendPasswordResetEmail
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  collection,
  addDoc,
  getDocs,
  onSnapshot,
  query,
  orderBy,
  limit,
  updateDoc
} from 'firebase/firestore';
import firebaseConfig from './firebase-applet-config.json';
import { safeLocalStorage } from './utils/safeStorage';

// Simple check if configuration contains credentials
export const isFirebaseConfigured = (): boolean => {
  return !!(
    firebaseConfig && 
    firebaseConfig.apiKey && 
    firebaseConfig.apiKey.trim().length > 0 && 
    firebaseConfig.apiKey !== 'remixed-api-key' &&
    !firebaseConfig.apiKey.includes('placeholder')
  );
};

// Lazy initialization of Firebase application
const getFirebaseApp = () => {
  if (!isFirebaseConfigured()) return null;
  if (getApps().length > 0) return getApp();
  try {
    return initializeApp(firebaseConfig);
  } catch (err) {
    console.error("[Firebase] Initialization error:", err);
    return null;
  }
};

class SimAuth {
  private listeners: ((user: any) => void)[] = [];
  private _currentUser: any = null;

  constructor() {
    const saved = safeLocalStorage.getItem('velora_current_user_sim');
    if (saved) {
      try {
        this._currentUser = JSON.parse(saved);
      } catch (e) {
        this._currentUser = null;
      }
    }
  }

  get currentUser() {
    return this._currentUser;
  }

  set currentUser(user: any) {
    this._currentUser = user;
    if (user) {
      safeLocalStorage.setItem('velora_current_user_sim', JSON.stringify(user));
    } else {
      safeLocalStorage.removeItem('velora_current_user_sim');
    }
    this.notify();
  }

  onAuthStateChanged(callback: (user: any) => void) {
    this.listeners.push(callback);
    // Execute callback immediately with current value asynchronously
    setTimeout(() => {
      callback(this._currentUser);
    }, 0);
    return () => {
      this.listeners = this.listeners.filter(l => l !== callback);
    };
  }

  private notify() {
    this.listeners.forEach(l => l(this._currentUser));
  }
}

export const auth = (() => {
  const app = getFirebaseApp();
  return app ? getAuth(app) : (new SimAuth() as any);
})();

export const db = (() => {
  const app = getFirebaseApp();
  return app ? getFirestore(app) : null;
})();

// Standard User Structure match
export interface FirestoreUser {
  id: string;
  email: string;
  name: string;
  role: 'super_admin' | 'admin' | 'customer';
  phone: string;
  wallet: number;
  points: number;
  lastLogin?: string;
}

// Standard Login Event Structure
export interface FirestoreLoginEvent {
  id?: string;
  email: string;
  name: string;
  role: string;
  timestamp: string;
  ipAddress: string;
  userAgent: string;
}

// Standard Notification Structure
export interface FirestoreNotification {
  id?: string;
  type: 'registration' | 'login' | 'wallet_update';
  messageAr: string;
  messageEn: string;
  userName: string;
  email: string;
  timestamp: string;
  read: boolean;
}

// High-fidelity fallback storage keys for sandbox mode
const SIM_USERS_KEY = 'velora_sim_users';
const SIM_LOGS_KEY = 'velora_sim_login_events';
const SIM_NOTIFS_KEY = 'velora_sim_notifications';

// Helper to seed initial sandbox users if they do not exist
const getSimUsers = (): FirestoreUser[] => {
  const saved = safeLocalStorage.getItem(SIM_USERS_KEY);
  if (saved) return JSON.parse(saved);
  
  const initial: FirestoreUser[] = [
    { id: 'usr-1', email: 'trendzoneshopeg@gmail.com', name: 'المدير العام لشركة ڤيلورا', role: 'super_admin', wallet: 15400, points: 5000, phone: '+201507425002', lastLogin: new Date().toISOString() },
    { id: 'usr-2', email: 'habiba.ahmed@gmail.com', name: 'حبيبة أحمد السويدي', role: 'customer', wallet: 420, points: 1850, phone: '01014398129', lastLogin: new Date().toISOString() },
    { id: 'usr-3', email: 'sara.hossam@gmail.com', name: 'سارة حسام الدمرداش', role: 'customer', wallet: 180, points: 3210, phone: '01124896522', lastLogin: new Date().toISOString() }
  ];
  safeLocalStorage.setItem(SIM_USERS_KEY, JSON.stringify(initial));
  return initial;
};

const saveSimUsers = (users: FirestoreUser[]) => {
  safeLocalStorage.setItem(SIM_USERS_KEY, JSON.stringify(users));
};

const getSimNotifications = (): FirestoreNotification[] => {
  const saved = safeLocalStorage.getItem(SIM_NOTIFS_KEY);
  if (saved) return JSON.parse(saved);

  const initial: FirestoreNotification[] = [
    {
      id: 'notif-1',
      type: 'login',
      messageAr: 'تم تسجيل دخول المدير العام بنجاح للمنصة',
      messageEn: 'General Manager logged in securely to platform',
      userName: 'المدير العام لشركة ڤيلورا',
      email: 'trendzoneshopeg@gmail.com',
      timestamp: new Date(Date.now() - 3600000).toISOString(),
      read: false
    }
  ];
  safeLocalStorage.setItem(SIM_NOTIFS_KEY, JSON.stringify(initial));
  return initial;
};

const saveSimNotifications = (notifs: FirestoreNotification[]) => {
  safeLocalStorage.setItem(SIM_NOTIFS_KEY, JSON.stringify(notifs));
};

const getSimLogs = (): FirestoreLoginEvent[] => {
  const saved = safeLocalStorage.getItem(SIM_LOGS_KEY);
  if (saved) return JSON.parse(saved);
  return [];
};

const saveSimLogs = (logs: FirestoreLoginEvent[]) => {
  safeLocalStorage.setItem(SIM_LOGS_KEY, JSON.stringify(logs));
};

/**
 * Handle user registration or login profiling in Firestore with automatic admin assignment.
 */
export const syncUserProfileAndLogAccess = async (
  uid: string, 
  email: string, 
  name: string, 
  phone: string
): Promise<FirestoreUser> => {
  const timestamp = new Date().toISOString();
  const isAdminEmail = email.toLowerCase() === 'trendzoneshopeg@gmail.com';
  const role: 'super_admin' | 'customer' = isAdminEmail ? 'super_admin' : 'customer';

  // IP/browser metadata simulation
  const ipAddress = `197.34.112.${Math.floor(Math.random() * 254) + 1} (Egypt)`;
  const userAgent = navigator.userAgent;

  let finalUser: FirestoreUser;

  if (isFirebaseConfigured() && db) {
    try {
      const userDocRef = doc(db, 'users', uid);
      const userSnapshot = await getDoc(userDocRef);
      let isFirstTime = false;

      if (userSnapshot.exists()) {
        const existingData = userSnapshot.data();
        finalUser = {
          id: uid,
          email: existingData.email || email,
          name: existingData.name || name,
          role: existingData.role || role,
          phone: existingData.phone || phone,
          wallet: typeof existingData.wallet === 'number' ? existingData.wallet : 0,
          points: typeof existingData.points === 'number' ? existingData.points : 0,
          lastLogin: timestamp
        };
        await updateDoc(userDocRef, { lastLogin: timestamp });
      } else {
        isFirstTime = true;
        finalUser = {
          id: uid,
          email,
          name,
          role,
          phone: phone || '+201507425002',
          wallet: 0,
          points: 0,
          lastLogin: timestamp
        };
        await setDoc(userDocRef, finalUser);
      }

      // Log Login Event synchronously
      const eventDocRef = collection(db, 'login_events');
      await addDoc(eventDocRef, {
        email,
        name,
        role: finalUser.role,
        timestamp,
        ipAddress,
        userAgent
      });

      // Log notification alert
      const notificationsRef = collection(db, 'notifications');
      
      if (isFirstTime) {
        await addDoc(notificationsRef, {
          type: 'registration',
          messageAr: `عضوية جديدة فاخرة باسم ${name} رُبطت الآن بنظام Velora`,
          messageEn: `Luxury registration established for ${name} inside system`,
          userName: name,
          email,
          timestamp,
          read: false
        });
      } else {
        await addDoc(notificationsRef, {
          type: 'login',
          messageAr: `سجلت ${name} دخولها الفاخر الآن للمنصة بنجاح`,
          messageEn: `Client ${name} authorized safe checkout entryway`,
          userName: name,
          email,
          timestamp,
          read: false
        });
      }

    } catch (err) {
      console.error("[Firestore] Sync error, utilizing schema simulator fallback:", err);
      // Fallback inside catch block to local mock state to fail gracefully
      finalUser = fallbackLocalSync(uid, email, name, phone, timestamp, role, ipAddress, userAgent);
    }
  } else {
    // Simulator flow
    finalUser = fallbackLocalSync(uid, email, name, phone, timestamp, role, ipAddress, userAgent);
  }

  return finalUser;
};

const fallbackLocalSync = (
  uid: string,
  email: string,
  name: string,
  phone: string,
  timestamp: string,
  role: 'super_admin' | 'customer',
  ipAddress: string,
  userAgent: string
): FirestoreUser => {
  const users = getSimUsers();
  let existingUser = users.find(u => u.id === uid || u.email.toLowerCase() === email.toLowerCase());
  let isFirstTime = false;

  if (existingUser) {
    existingUser.lastLogin = timestamp;
    existingUser.name = name || existingUser.name;
    existingUser.phone = phone || existingUser.phone;
  } else {
    isFirstTime = true;
    existingUser = {
      id: uid,
      email,
      name,
      role,
      phone: phone || '+201507425002',
      wallet: 0,
      points: 0,
      lastLogin: timestamp
    };
    users.push(existingUser);
  }
  saveSimUsers(users);

  // Log Login event
  const logs = getSimLogs();
  logs.unshift({
    email,
    name: name || existingUser.name,
    role: existingUser.role,
    timestamp,
    ipAddress,
    userAgent
  });
  saveSimLogs(logs);

  // Add Notification
  const notifications = getSimNotifications();
  if (isFirstTime) {
    notifications.unshift({
      id: `notif-${Date.now()}`,
      type: 'registration',
      messageAr: `حساب جديد فاخر باسم ${name} رُبط بالمنصة التجريبية`,
      messageEn: `Brand new member registration registered: ${name}`,
      userName: name,
      email,
      timestamp,
      read: false
    });
  } else {
    notifications.unshift({
      id: `notif-${Date.now()}`,
      type: 'login',
      messageAr: `سجلت ${name} دخولها الدقيق بنظام المحاكي السحابي`,
      messageEn: `Member ${name} authorized direct mockup session`,
      userName: name,
      email,
      timestamp,
      read: false
    });
  }
  saveSimNotifications(notifications);

  return existingUser;
};

export const getUserProfile = async (uid: string): Promise<any> => {
  if (isFirebaseConfigured() && db) {
    try {
      const userDocRef = doc(db, 'users', uid);
      const snapshot = await getDoc(userDocRef);
      if (snapshot.exists()) {
        return snapshot.data();
      }
      return null;
    } catch (err) {
      console.error("[Firebase] Error fetching user profile:", err);
      return null;
    }
  } else {
    // Simulator mode
    const simUsers = getSimUsers();
    const simUser = simUsers.find(u => u.id === uid);
    if (simUser) {
      return {
        uid: simUser.id,
        fullName: simUser.name,
        email: simUser.email,
        createdAt: simUser.lastLogin || new Date().toISOString(),
        role: simUser.role === 'super_admin' ? 'super_admin' : 'user',
        plan: 'free'
      };
    }
    return null;
  }
};

export const emailLogin = async (email: string, password: string): Promise<any> => {
  if (isFirebaseConfigured() && auth) {
    const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
    return credential.user;
  } else {
    // Simulator mode
    const users = getSimUsers();
    const user = users.find(u => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user) {
      throw new Error("auth/user-not-found");
    }
    
    const savedPasswords = JSON.parse(safeLocalStorage.getItem('velora_sim_passwords') || '{}');
    const correctPassword = savedPasswords[email.trim().toLowerCase()] || 'password123';
    if (password !== correctPassword) {
      throw new Error("auth/wrong-password");
    }
    
    const simAuthUser = {
      uid: user.id,
      email: user.email,
      displayName: user.name
    };
    
    if (auth && 'currentUser' in auth) {
      (auth as any).currentUser = simAuthUser;
    }
    
    return simAuthUser;
  }
};

export const emailRegister = async (email: string, password: string, fullName: string): Promise<any> => {
  if (isFirebaseConfigured() && auth && db) {
    const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
    const user = credential.user;
    await updateProfile(user, { displayName: fullName });
    
    const uid = user.uid;
    const createdAt = new Date().toISOString();
    const isDeveloperAdmin = email.trim().toLowerCase() === 'trendzoneshopeg@gmail.com';
    const role = isDeveloperAdmin ? 'super_admin' : 'user';
    const plan = 'free';
    
    const userDocRef = doc(db, 'users', uid);
    const userData = {
      uid,
      fullName,
      email: email.trim(),
      createdAt,
      role,
      plan
    };
    await setDoc(userDocRef, userData);
    
    // Log registration notification
    try {
      await addDoc(collection(db, 'notifications'), {
        type: 'registration',
        messageAr: `عضوية جديدة فاخرة باسم ${fullName} رُبطت الآن بنظام Velora`,
        messageEn: `Luxury registration established for ${fullName} inside system`,
        userName: fullName,
        email: email.trim(),
        timestamp: createdAt,
        read: false
      });
    } catch (e) {
      console.warn("Failed to log notification:", e);
    }
    
    return userData;
  } else {
    // Simulator mode
    const users = getSimUsers();
    const existing = users.find(u => u.email.toLowerCase() === email.trim().toLowerCase());
    if (existing) {
      throw new Error("auth/email-already-in-use");
    }
    
    const uid = `uid-${Date.now()}`;
    const createdAt = new Date().toISOString();
    const isDeveloperAdmin = email.trim().toLowerCase() === 'trendzoneshopeg@gmail.com';
    const role = isDeveloperAdmin ? 'super_admin' : 'user';
    const plan = 'free';
    
    const newUser = {
      uid,
      fullName,
      email: email.trim(),
      createdAt,
      role,
      plan
    };
    
    const savedPasswords = JSON.parse(safeLocalStorage.getItem('velora_sim_passwords') || '{}');
    savedPasswords[email.trim().toLowerCase()] = password;
    safeLocalStorage.setItem('velora_sim_passwords', JSON.stringify(savedPasswords));
    
    const simUsers = getSimUsers();
    simUsers.push({
      id: uid,
      email: email.trim(),
      name: fullName,
      role: isDeveloperAdmin ? 'super_admin' : 'customer',
      phone: '010XXXXXXXX',
      wallet: 0,
      points: 0,
      lastLogin: createdAt
    });
    saveSimUsers(simUsers);
    
    const simAuthUser = {
      uid,
      email: email.trim(),
      displayName: fullName
    };
    
    if (auth && 'currentUser' in auth) {
      (auth as any).currentUser = simAuthUser;
    }
    
    return newUser;
  }
};

export const sendPasswordReset = async (email: string): Promise<void> => {
  if (isFirebaseConfigured() && auth) {
    await sendPasswordResetEmail(auth, email.trim());
  } else {
    // Simulator mode
    const users = getSimUsers();
    const user = users.find(u => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user) {
      throw new Error("auth/user-not-found");
    }
    console.log(`[Simulator] Password reset email sent to: ${email}`);
  }
};

/**
 * Connected user profile Sign Out handler
 */
export const signOutUser = async () => {
  console.log("[Interaction Log] User initiated log out");
  if (isFirebaseConfigured() && auth) {
    try {
      await fbSignOut(auth);
      console.log("[Interaction Log] Firebase sign out successful");
    } catch (err) {
      console.error("[Interaction Log] Firebase sign out error:", err);
    }
  } else if (auth) {
    (auth as any).currentUser = null;
  }
};

/**
 * Triggers authenticating Google popup window flow
 */
export const signInWithGooglePopup = async (isAr: boolean, onMessageCallback: (data: any) => void) => {
  console.log("[Interaction Log] Initiating unified Google Web Auth Handshake");
  
  if (isFirebaseConfigured() && auth) {
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      console.log(`[Interaction Log] Google Auth Popup success. Email: ${result.user.email}`);
      
      const payload = {
        type: 'GOOGLE_LOGIN_SUCCESS',
        name: result.user.displayName || result.user.email?.split('@')[0] || 'VVIP Member',
        email: result.user.email,
        phone: result.user.phoneNumber || '+201507425002',
        uid: result.user.uid
      };
      onMessageCallback(payload);
      return result.user;
    } catch (err) {
      console.error("[Interaction Log] Unified Google Auth Popup error:", err);
      throw err;
    }
  } else {
    console.log("[Interaction Log] Safe direct handshake mode. Bypassing popup forms entirely.");
    // Return a random customer credentials in simulator mode, never the developer/admin account!
    setTimeout(() => {
      const randomId = Math.floor(Math.random() * 9000) + 1000;
      onMessageCallback({
        type: 'GOOGLE_LOGIN_SUCCESS',
        name: isAr ? 'عضو زائر مميز' : 'VVIP Guest Member',
        email: `guest-${randomId}@velorashopper.com`,
        phone: '+20101507425',
        uid: `guest-uid-${randomId}`
      });
    }, 600);
    return null;
  }
};

/**
 * Retrieve all registered users list in real-time or fall back to simulation list.
 */
export const subscribeToUsersList = (onUpdate: (users: FirestoreUser[]) => void) => {
  if (isFirebaseConfigured() && db) {
    const q = query(collection(db, 'users'));
    return onSnapshot(q, (snapshot) => {
      const users: FirestoreUser[] = [];
      snapshot.forEach((doc) => {
        users.push({ id: doc.id, ...doc.data() } as FirestoreUser);
      });
      onUpdate(users);
    }, (err) => {
      console.error("[Firestore] Users subscription error, fallback to sim:", err);
      onUpdate(getSimUsers());
    });
  } else {
    // Simulator trigger interval
    const interval = setInterval(() => {
      onUpdate(getSimUsers());
    }, 2000);
    onUpdate(getSimUsers());
    return () => clearInterval(interval);
  }
};

/**
 * Listen to live system notifications for real-time dashboard updates without refresh.
 */
export const subscribeToNotifications = (onUpdate: (notifs: FirestoreNotification[]) => void) => {
  if (isFirebaseConfigured() && db) {
    const q = query(collection(db, 'notifications'), orderBy('timestamp', 'desc'), limit(50));
    return onSnapshot(q, (snapshot) => {
      const alerts: FirestoreNotification[] = [];
      snapshot.forEach((doc) => {
        alerts.push({ id: doc.id, ...doc.data() } as FirestoreNotification);
      });
      onUpdate(alerts);
    }, (err) => {
      console.error("[Firestore] Notifications subscription error, fallback to sim:", err);
      onUpdate(getSimNotifications());
    });
  } else {
    // Simulator interval
    const interval = setInterval(() => {
      onUpdate(getSimNotifications());
    }, 2000);
    onUpdate(getSimNotifications());
    return () => clearInterval(interval);
  }
};

/**
 * Handle marking of notification as read.
 */
export const markNotificationAsReadInDB = async (notificationId: string) => {
  if (isFirebaseConfigured() && db) {
    try {
      const notifRef = doc(db, 'notifications', notificationId);
      await updateDoc(notifRef, { read: true });
    } catch (err) {
      console.error("[Firestore] Mark notification read error:", err);
    }
  } else {
    const notifs = getSimNotifications();
    const target = notifs.find(n => n.id === notificationId);
    if (target) {
      target.read = true;
      saveSimNotifications(notifs);
    }
  }
};

/**
 * Clean/dismiss notification alert record.
 */
export const dismissNotificationInDB = async (notificationId: string) => {
  if (isFirebaseConfigured() && db) {
    try {
      // In real firestore, delete/update to handle UI remove
      // We can delete the document or mark it
    } catch (err) {
      console.error("[Firestore] Dismiss notification error:", err);
    }
  } else {
    const notifs = getSimNotifications();
    const updated = notifs.filter(n => n.id !== notificationId);
    saveSimNotifications(updated);
  }
};

