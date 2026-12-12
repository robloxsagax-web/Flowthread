import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from './AuthContext';
import { AppNotification } from '../types/flowthread';

interface NotificationContextValue {
  notifications: AppNotification[];
  unreadCount: number;
  markAsRead: (notifId: string) => Promise<void>;
  deleteNotification: (notifId: string) => Promise<void>;
}

const NotificationContext = createContext<NotificationContextValue>({
  notifications: [],
  unreadCount: 0,
  markAsRead: async () => {},
  deleteNotification: async () => {},
});

export async function createUserNotification(params: {
  recipientId: string;
  senderId: string;
  type: AppNotification['type'];
  title: string;
  body: string;
  threadId?: string;
}) {
  if (!params.recipientId || params.recipientId === params.senderId) return;
  const path = `users/${params.recipientId}/notifications`;
  try {
    await addDoc(collection(db, path), {
      recipientId: params.recipientId,
      senderId: params.senderId,
      type: params.type,
      title: params.title.slice(0, 140),
      body: params.body.slice(0, 400),
      ...(params.threadId ? { threadId: params.threadId.slice(0, 128) } : {}),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.error('Notification write skipped:', err);
  }
}

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { firebaseUser, authReady } = useAuth();
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const uid = firebaseUser?.emailVerified ? firebaseUser.uid : null;

  useEffect(() => {
    if (!authReady || !uid) {
      setNotifications([]);
      return;
    }
    const path = `users/${uid}/notifications`;
    const q = query(
      collection(db, path),
      where('recipientId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(40)
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const items: AppNotification[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AppNotification, 'id'>),
        }));
        setNotifications(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );

    return unsubscribe;
  }, [authReady, uid]);

  const markAsRead = async (notifId: string) => {
    if (!uid) return;
    const path = `users/${uid}/notifications/${notifId}`;
    try {
      await updateDoc(doc(db, 'users', uid, 'notifications', notifId), { read: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const deleteNotification = async (notifId: string) => {
    if (!uid) return;
    const path = `users/${uid}/notifications/${notifId}`;
    try {
      await deleteDoc(doc(db, 'users', uid, 'notifications', notifId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <NotificationContext.Provider
      value={{ notifications, unreadCount, markAsRead, deleteNotification }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  return useContext(NotificationContext);
}
