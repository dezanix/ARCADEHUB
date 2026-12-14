import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, doc, getDocs, limit, or, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { UserPlus, Check } from 'lucide-react';
import { OfflineGate } from '../components/OfflineGate';
import { db as firestore } from '../lib/firebase';
import { useArcadeStore } from '../store/useArcadeStore';

interface FriendRecord {
  id: string;
  requesterId: string;
  requesterName: string;
  recipientId: string;
  recipientName: string;
  status: 'pending' | 'accepted';
}

export const FriendsPage: React.FC = () => {
  const user = useArcadeStore((s) => s.user);
  const username = useArcadeStore((s) => s.username);
  const [searchName, setSearchName] = useState('');
  const [searchResults, setSearchResults] = useState<{ uid: string; username: string }[]>([]);
  const [friends, setFriends] = useState<FriendRecord[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadFriends = async () => {
    if (!user) return;
    const q = query(
      collection(firestore, 'friendships'),
      or(where('requesterId', '==', user.uid), where('recipientId', '==', user.uid)),
      limit(30),
    );
    const snap = await getDocs(q);
    setFriends(
      snap.docs.map((d) => ({
        id: d.id,
        requesterId: String(d.data().requesterId),
        requesterName: String(d.data().requesterName ?? 'Player'),
        recipientId: String(d.data().recipientId),
        recipientName: String(d.data().recipientName ?? 'Player'),
        status: d.data().status === 'accepted' ? 'accepted' : 'pending',
      })),
    );
  };

  useEffect(() => {
    loadFriends().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchName.trim()) return;
    const snap = await getDocs(query(collection(firestore, 'users'), limit(25)));
    const term = searchName.trim().toLowerCase();
    setSearchResults(
      snap.docs
        .map((d) => ({ uid: d.id, username: String(d.data().username ?? '') }))
        .filter((p) => p.uid !== user?.uid && p.username.toLowerCase().includes(term)),
    );
  };

  const sendRequest = async (targetUid: string, targetName: string) => {
    if (!user) return;
    const id = [user.uid, targetUid].sort().join('_');
    const now = new Date().toISOString();
    await setDoc(doc(firestore, 'friendships', id), {
      id,
      requesterId: user.uid,
      requesterName: username,
      recipientId: targetUid,
      recipientName: targetName,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    });
    setFeedback(`Friend invite sent to ${targetName}`);
    await loadFriends();
  };

  const acceptRequest = async (id: string) => {
    await updateDoc(doc(firestore, 'friendships', id), {
      status: 'accepted',
      updatedAt: new Date().toISOString(),
    });
    await loadFriends();
  };

  return (
    <OfflineGate featureName="Friends">
      <div className="space-y-6">
        <h1 className="font-display text-3xl sm:text-4xl">Friends &amp; Invites</h1>

        {!user ? (
          <div className="nb-card bg-[#FFE14D] p-6 max-w-xl space-y-3">
            <h2 className="font-display text-xl">Sign In Required for Friends</h2>
            <p className="text-sm">Guest profiles are local-only. Sign in with Google to add friends and send 1v1 invites.</p>
            <Link to="/auth" className="nb-btn bg-white px-4 py-2 text-sm font-bold inline-block">
              Sign In
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="nb-card p-6 bg-white space-y-4">
              <h2 className="font-display text-xl">Find Players</h2>
              <form onSubmit={handleSearch} className="flex gap-2">
                <input
                  type="text"
                  value={searchName}
                  onChange={(e) => setSearchName(e.target.value)}
                  placeholder="Search by username..."
                  className="flex-1 nb-border-2 bg-[#FFFDF5] px-3 py-2 text-sm"
                />
                <button type="submit" className="nb-btn bg-[#FFE14D] px-4 py-2 text-sm font-bold">
                  Search
                </button>
              </form>
              {feedback && <p className="text-xs font-mono font-bold text-emerald-700">{feedback}</p>}
              <div className="space-y-2">
                {searchResults.map((r) => (
                  <div key={r.uid} className="nb-border-2 p-3 flex items-center justify-between bg-[#FFFDF5]">
                    <span className="font-bold text-sm">{r.username}</span>
                    <button
                      onClick={() => sendRequest(r.uid, r.username)}
                      className="nb-btn bg-[#B7F7A8] px-3 py-1 text-xs font-bold flex items-center gap-1"
                    >
                      <UserPlus className="w-3.5 h-3.5" /> Add
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="nb-card p-6 bg-white space-y-4">
              <h2 className="font-display text-xl">Your Connections ({friends.length})</h2>
              {friends.length === 0 ? (
                <p className="text-sm text-neutral-600">No friend connections yet.</p>
              ) : (
                <div className="space-y-2">
                  {friends.map((f) => {
                    const otherName = f.requesterId === user.uid ? f.recipientName : f.requesterName;
                    const canAccept = f.status === 'pending' && f.recipientId === user.uid;
                    return (
                      <div key={f.id} className="nb-border-2 p-3 flex items-center justify-between bg-[#FFFDF5]">
                        <div>
                          <div className="font-bold text-sm">{otherName}</div>
                          <div className="font-mono text-xs text-neutral-600">{f.status.toUpperCase()}</div>
                        </div>
                        {canAccept ? (
                          <button
                            onClick={() => acceptRequest(f.id)}
                            className="nb-btn bg-[#B7F7A8] px-3 py-1 text-xs font-bold flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" /> Accept
                          </button>
                        ) : f.status === 'accepted' ? (
                          <Link to="/room" className="nb-btn bg-[#FFE14D] px-3 py-1 text-xs font-bold">
                            Invite 1v1
                          </Link>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </OfflineGate>
  );
};
