import React, { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { collection, query, where, orderBy, limit, onSnapshot } from 'firebase/firestore';
import { Wallet as WalletIcon, ArrowUpRight } from 'lucide-react';
import { db, formatTimestamp, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { AppShell } from '../components/AppShell';
import { TransactionRecord } from '../types/flowthread';

export function Wallet() {
  const { firebaseUser } = useAuth();
  const uid = firebaseUser?.uid || '';
  const [incomingTx, setIncomingTx] = useState<TransactionRecord[]>([]);
  const [outgoingTx, setOutgoingTx] = useState<TransactionRecord[]>([]);
  const [viewMode, setViewMode] = useState<'received' | 'sent'>('received');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!uid) return;
    setLoading(true);
    const qIn = query(
      collection(db, 'transactions'),
      where('toId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const qOut = query(
      collection(db, 'transactions'),
      where('fromId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );

    const unsubIn = onSnapshot(
      qIn,
      (snap) => {
        setIncomingTx(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TransactionRecord, 'id'>) })));
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'transactions');
      }
    );

    const unsubOut = onSnapshot(
      qOut,
      (snap) => {
        setOutgoingTx(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TransactionRecord, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'transactions')
    );

    return () => {
      unsubIn();
      unsubOut();
    };
  }, [uid]);

  const totalRevenue = useMemo(
    () => incomingTx.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0),
    [incomingTx]
  );

  const totalPaid = useMemo(
    () => outgoingTx.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0),
    [outgoingTx]
  );

  const activeList = viewMode === 'received' ? incomingTx : outgoingTx;

  return (
    <AppShell title="Earnings & Payout Wallet">
      {/* Top KPI Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-8">
        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <p className="text-xs font-medium text-slate-500">Total Verified Earnings</p>
          <p className="font-mono text-3xl font-bold text-slate-900 tabular-nums mt-2">
            ${totalRevenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="text-xs text-emerald-700 mt-1.5 font-medium">
            $0.00 FlowThread platform fees deducted
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <p className="text-xs font-medium text-slate-500">Total Client Payments Sent</p>
          <p className="font-mono text-3xl font-bold text-slate-900 tabular-nums mt-2">
            ${totalPaid.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="text-xs text-slate-500 mt-1.5">Verified across direct payment methods</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <p className="text-xs font-medium text-slate-500">Completed Payouts</p>
          <p className="font-mono text-3xl font-bold text-slate-900 tabular-nums mt-2">
            {incomingTx.length + outgoingTx.length}
          </p>
          <p className="text-xs text-slate-500 mt-1.5">Logged in Proof-of-Work ledger</p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center justify-between gap-4 mb-4">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
          <button
            type="button"
            onClick={() => setViewMode('received')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              viewMode === 'received' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Earnings Received ({incomingTx.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('sent')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              viewMode === 'sent' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            Payments Sent ({outgoingTx.length})
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 bg-white border border-slate-200 rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : activeList.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center">
          <WalletIcon className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-900">No verified transactions yet</h3>
          <p className="text-sm text-slate-500 mt-1">
            When a milestone payment is confirmed in a workspace thread, it appears here with a $0 fee receipt.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
          {activeList.map((tx) => (
            <div key={tx.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">{tx.taskTitle}</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {viewMode === 'received' ? `From ${tx.fromName || 'Client'}` : `To ${tx.toName || 'Freelancer'}`} ·{' '}
                  {tx.paymentMethod} · <span className="font-mono">{formatTimestamp(tx.createdAt)}</span>
                </p>
              </div>
              <div className="flex items-center gap-4 shrink-0">
                <div className="text-right">
                  <p className="font-mono text-base font-bold text-slate-900 tabular-nums">
                    ${Number(tx.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                  <p className="text-[11px] font-mono text-emerald-700">Platform fee: $0.00</p>
                </div>
                <Link
                  to={`/threads/${tx.threadId}`}
                  className="p-2 text-slate-400 hover:text-slate-900 rounded-lg hover:bg-slate-100"
                  title="Open thread"
                >
                  <ArrowUpRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}
