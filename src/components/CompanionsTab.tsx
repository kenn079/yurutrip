import { useState } from 'react';
import { FriendRequest, Trip, UserProfile } from '../types/trip';

interface CompanionsTabProps {
  trip: Trip;
  isCloudMode: boolean;
  userProfile: UserProfile | null;
  friends: UserProfile[];
  friendRequests: FriendRequest[];
  pendingJoinCode: string | null;
  authError: string | null;
  isSigningIn: boolean;
  isInAppBrowserEnv: boolean;
  onClearAuthError: () => void;
  onClearPendingJoinCode: () => void;
  onAddVirtualMember: (name: string) => void;
  onUpdateMemberName: (memberId: string, name: string) => void;
  onRemoveMember: (memberId: string) => void;
  onAddFriendToTrip: (friend: UserProfile) => void;
  onSignInGoogle: () => void;
  onSignInGoogleRedirect: () => void;
  onSignOutGoogle: () => void;
  onUploadLocalTrips: () => void;
  onSendFriendRequest: (query: string) => Promise<boolean>;
  onRespondFriendRequest: (req: FriendRequest, accept: boolean) => void;
  onJoinByInviteCode: (code: string) => Promise<unknown>;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export function CompanionsTab({
  trip,
  isCloudMode,
  userProfile,
  friends,
  friendRequests,
  pendingJoinCode,
  authError,
  isSigningIn,
  isInAppBrowserEnv,
  onClearAuthError,
  onClearPendingJoinCode,
  onAddVirtualMember,
  onUpdateMemberName,
  onRemoveMember,
  onAddFriendToTrip,
  onSignInGoogle,
  onSignInGoogleRedirect,
  onSignOutGoogle,
  onUploadLocalTrips,
  onSendFriendRequest,
  onRespondFriendRequest,
  onJoinByInviteCode,
  onToast,
}: CompanionsTabProps) {
  const [newMemberName, setNewMemberName] = useState('');
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [friendQuery, setFriendQuery] = useState('');
  const [inviteInput, setInviteInput] = useState(pendingJoinCode || '');

  const handleAddMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberName.trim()) return;
    onAddVirtualMember(newMemberName);
    setNewMemberName('');
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast(`已複製${label}`, 'success');
    } catch {
      onToast('複製失敗，請手動選取', 'error');
    }
  };

  const inviteUrl = `${window.location.origin}${window.location.pathname}?join=${trip.inviteCode}`;

  const handleSendFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!friendQuery.trim()) return;
    const ok = await onSendFriendRequest(friendQuery);
    if (ok) setFriendQuery('');
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteInput.trim()) return;
    const joined = await onJoinByInviteCode(inviteInput);
    if (joined) setInviteInput('');
  };

  return (
    <div className="p-4 pb-24 max-w-lg mx-auto w-full space-y-4">
      {/* 收到 URL 邀請碼提示 */}
      {pendingJoinCode && (
        <div className="bg-blue-50 border-2 border-blue-200 rounded-2xl p-4 shadow-sm">
          <p className="text-xs font-black text-blue-600 mb-1">
            <i className="fa-solid fa-envelope-open-text mr-1.5" />
            收到共編行程邀請碼：{pendingJoinCode}
          </p>
          <div className="flex gap-2 mt-2">
            <button
              type="button"
              onClick={() => onJoinByInviteCode(pendingJoinCode)}
              className="flex-1 py-2 rounded-xl bg-blue-500 text-white text-xs font-bold shadow-sm hover:bg-blue-600"
            >
              立即加入行程
            </button>
            <button
              type="button"
              onClick={onClearPendingJoinCode}
              className="px-3 py-2 rounded-xl bg-white text-slate-400 border border-slate-200 text-xs font-bold"
            >
              略過
            </button>
          </div>
        </div>
      )}

      {/* Google 帳號登入入口 */}
      <section className="bg-white rounded-2xl p-5 border-2 border-blue-100 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-black text-slate-700 flex items-center gap-2">
            <i className="fa-brands fa-google text-blue-500" />
            Google 帳號與同步
          </h2>
          {isCloudMode && (
            <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
              已連線同步
            </span>
          )}
        </div>

        {isCloudMode && userProfile ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 bg-blue-50/60 p-3 rounded-xl border border-blue-100">
              <div className="flex items-center gap-2.5 min-w-0">
                {userProfile.photoURL ? (
                  <img
                    src={userProfile.photoURL}
                    alt={userProfile.displayName}
                    className="w-10 h-10 rounded-full object-cover border-2 border-white shadow-sm"
                  />
                ) : (
                  <span className="w-10 h-10 rounded-full bg-rinBlue text-white font-black flex items-center justify-center">
                    {userProfile.displayName.slice(0, 1)}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-black text-slate-700 truncate">
                    {userProfile.displayName}
                  </p>
                  <p className="text-[11px] text-slate-400 truncate">{userProfile.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onSignOutGoogle}
                className="text-xs font-bold text-slate-400 hover:text-red-400 px-2 py-1"
              >
                登出
              </button>
            </div>

            <div className="flex items-center justify-between bg-amber-50 border border-orange-200 rounded-xl px-3 py-2">
              <div>
                <p className="text-[10px] font-bold text-orange-400">我的專屬好友代碼</p>
                <p className="text-sm font-black font-mono text-orange-600 tracking-wider">
                  {userProfile.friendCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCopyText(userProfile.friendCode, '好友代碼')}
                className="px-3 py-1.5 rounded-lg bg-white border border-orange-200 text-orange-500 text-xs font-bold hover:bg-orange-50"
              >
                複製
              </button>
            </div>

            <button
              type="button"
              onClick={onUploadLocalTrips}
              className="w-full py-2.5 rounded-xl bg-blue-50 text-blue-600 border border-blue-200 text-xs font-bold hover:bg-blue-100 transition-colors"
            >
              <i className="fa-solid fa-cloud-arrow-up mr-1.5" /> 將本機行程同步到帳號
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-slate-500 leading-relaxed">
              登入 Google 帳號即可跨手機即時同步行程、加旅伴好友，並邀請大家一起編輯與分帳 △
            </p>

            {isInAppBrowserEnv && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800 space-y-2">
                <p className="font-bold leading-relaxed">
                  <i className="fa-solid fa-triangle-exclamation mr-1.5 text-amber-500" />
                  偵測到正在 App 內建瀏覽器（LINE / IG / FB 等）開啟，Google 會封鎖登入。請改用 Safari 或 Chrome 開啟！
                </p>
                <button
                  type="button"
                  onClick={() => handleCopyText(window.location.href, '網址')}
                  className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-700 font-bold text-[11px]"
                >
                  <i className="fa-regular fa-copy mr-1" /> 複製網址去瀏覽器開
                </button>
              </div>
            )}

            {authError && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-700 flex items-start justify-between gap-2">
                <p className="leading-relaxed font-medium break-words flex-1">{authError}</p>
                <button
                  type="button"
                  onClick={onClearAuthError}
                  aria-label="關閉錯誤訊息"
                  className="text-red-400 hover:text-red-600 flex-none px-1"
                >
                  <i className="fa-solid fa-times" />
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={isSigningIn}
              onClick={onSignInGoogle}
              className="w-full py-3.5 rounded-xl bg-rinBlue text-white font-bold text-sm shadow-md shadow-blue-200 hover:bg-blue-600 active:scale-[0.98] disabled:opacity-60 flex items-center justify-center gap-2.5 transition-all"
            >
              <span className="w-6 h-6 rounded-full bg-white text-blue-500 flex items-center justify-center text-xs shadow-sm">
                <i className={isSigningIn ? 'fa-solid fa-spinner fa-spin' : 'fa-brands fa-google'} />
              </span>
              {isSigningIn ? '正在開啟登入…' : '使用 Google 帳號登入'}
            </button>

            <button
              type="button"
              disabled={isSigningIn}
              onClick={onSignInGoogleRedirect}
              className="w-full text-[11px] font-bold text-slate-400 hover:text-blue-500 py-1 transition-colors"
            >
              彈出視窗沒反應？點此改用轉址方式登入
            </button>
          </div>
        )}
      </section>

      {/* 本趟行程旅伴 */}
      <section className="bg-white rounded-2xl p-5 border-2 border-orange-100 shadow-sm space-y-4">
        <div className="flex justify-between items-center">
          <h2 className="text-sm font-black text-slate-700 flex items-center gap-2">
            <i className="fa-solid fa-user-group text-orange-400" />
            本趟行程旅伴（{trip.members.length}）
          </h2>
          <span className="text-[10px] font-bold text-orange-400 bg-orange-50 px-2 py-0.5 rounded-full border border-orange-100">
            分帳共用
          </span>
        </div>

        <div className="space-y-2">
          {trip.members.map((m) => (
            <div
              key={m.id}
              className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100"
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                {m.photoURL ? (
                  <img
                    src={m.photoURL}
                    alt={m.name}
                    className="w-8 h-8 rounded-full object-cover border border-white shadow-sm flex-none"
                  />
                ) : (
                  <span
                    className="w-8 h-8 rounded-full flex items-center justify-center text-white font-black text-xs shadow-sm flex-none"
                    style={{ backgroundColor: m.color }}
                  >
                    {m.name.slice(0, 1)}
                  </span>
                )}

                {editingMemberId === m.id ? (
                  <div className="flex items-center gap-1.5 flex-1">
                    <input
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      autoFocus
                      className="flex-1 bg-white border border-orange-300 rounded-lg px-2 py-1 text-xs font-bold outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateMemberName(m.id, editingName);
                        setEditingMemberId(null);
                      }}
                      className="text-xs font-bold text-white bg-orange-400 px-2 py-1 rounded-lg"
                    >
                      儲存
                    </button>
                  </div>
                ) : (
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-700 truncate flex items-center gap-1.5">
                      {m.name}
                      {m.uid ? (
                        <span className="text-[9px] font-bold bg-blue-50 text-blue-500 border border-blue-100 px-1.5 py-0.5 rounded">
                          Google
                        </span>
                      ) : (
                        <span className="text-[9px] font-bold bg-amber-50 text-amber-600 border border-amber-200 px-1.5 py-0.5 rounded">
                          免登入旅伴
                        </span>
                      )}
                    </p>
                  </div>
                )}
              </div>

              {editingMemberId !== m.id && (
                <div className="flex items-center gap-1 flex-none">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMemberId(m.id);
                      setEditingName(m.name);
                    }}
                    aria-label="修改旅伴名稱"
                    className="w-7 h-7 rounded-lg bg-white border border-slate-100 text-slate-400 hover:text-orange-400 text-xs flex items-center justify-center"
                  >
                    <i className="fa-solid fa-pen" />
                  </button>
                  {trip.members.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onRemoveMember(m.id)}
                      aria-label="移除旅伴"
                      className="w-7 h-7 rounded-lg bg-red-50 border border-red-100 text-red-400 hover:bg-red-100 text-xs flex items-center justify-center"
                    >
                      <i className="fa-solid fa-times" />
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* 新增虛擬旅伴 */}
        <form onSubmit={handleAddMember} className="flex gap-2">
          <input
            type="text"
            value={newMemberName}
            onChange={(e) => setNewMemberName(e.target.value)}
            placeholder="新增旅伴暱稱（免登入即可分帳）"
            className="flex-1 bg-slate-50 border border-slate-200 px-3 py-2.5 rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-orange-300"
          />
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-orange-400 text-white text-xs font-bold shadow-sm hover:bg-orange-500 active:scale-95 transition-all flex-none"
          >
            <i className="fa-solid fa-plus mr-1" /> 加入
          </button>
        </form>

        {/* 行程邀請碼與連結 */}
        <div className="pt-3 border-t border-orange-100/80 space-y-2">
          <div className="flex items-center justify-between bg-blue-50/70 border border-blue-100 rounded-xl px-3 py-2.5">
            <div>
              <p className="text-[10px] font-bold text-blue-400">本行程邀請碼</p>
              <p className="text-base font-black tracking-widest text-blue-600 font-mono">
                {trip.inviteCode}
              </p>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => handleCopyText(trip.inviteCode, '邀請碼')}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-blue-200 text-blue-500 text-[11px] font-bold hover:bg-blue-50"
              >
                複製代碼
              </button>
              <button
                type="button"
                onClick={() => handleCopyText(inviteUrl, '邀請連結')}
                className="px-2.5 py-1.5 rounded-lg bg-blue-500 text-white text-[11px] font-bold hover:bg-blue-600"
              >
                複製連結
              </button>
            </div>
          </div>

          <form onSubmit={handleJoinSubmit} className="flex gap-2">
            <input
              type="text"
              value={inviteInput}
              onChange={(e) => setInviteInput(e.target.value.toUpperCase())}
              placeholder="輸入旅伴的行程邀請碼加入"
              className="flex-1 bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-mono font-bold uppercase outline-none focus:border-blue-300"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-blue-500 text-white text-xs font-bold hover:bg-blue-600 flex-none"
            >
              加入行程
            </button>
          </form>
        </div>
      </section>

      {/* 好友名單與邀請 */}
      <section className="bg-white rounded-2xl p-5 border-2 border-pink-100 shadow-sm space-y-3">
        <h2 className="text-sm font-black text-slate-700 flex items-center gap-2">
          <i className="fa-solid fa-heart text-nadeshikoPink" />
          好友名單
          {friendRequests.length > 0 && (
            <span className="bg-nadeshikoPink text-white text-[10px] px-2 py-0.5 rounded-full">
              {friendRequests.length} 則新邀請
            </span>
          )}
        </h2>

        {!isCloudMode ? (
          <p className="text-xs text-slate-400 py-3 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
            登入上方 Google 帳號後，即可透過好友代碼或 Email 加旅伴好友 △
          </p>
        ) : (
          <>
            <form onSubmit={handleSendFriend} className="flex gap-2">
              <input
                type="text"
                value={friendQuery}
                onChange={(e) => setFriendQuery(e.target.value)}
                placeholder="輸入好友代碼 (CAMP-XXXX) 或 Email"
                className="flex-1 bg-slate-50 border border-slate-200 px-3 py-2.5 rounded-xl text-xs outline-none focus:border-pink-300"
              />
              <button
                type="submit"
                className="px-3.5 py-2.5 rounded-xl bg-nadeshikoPink text-white text-xs font-bold shadow-sm hover:opacity-90 flex-none"
              >
                加好友
              </button>
            </form>

            {friendRequests.length > 0 && (
              <div className="space-y-2 pt-1">
                <p className="text-[11px] font-bold text-slate-400">待確認邀請</p>
                {friendRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-2 bg-pink-50/60 border border-pink-100 p-2.5 rounded-xl"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-700 truncate">{req.fromName}</p>
                      <p className="text-[10px] text-slate-400 truncate">{req.fromEmail}</p>
                    </div>
                    <div className="flex gap-1.5 flex-none">
                      <button
                        type="button"
                        onClick={() => onRespondFriendRequest(req, true)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500 text-white text-[11px] font-bold"
                      >
                        接受
                      </button>
                      <button
                        type="button"
                        onClick={() => onRespondFriendRequest(req, false)}
                        className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-400 text-[11px] font-bold"
                      >
                        略過
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2 pt-1">
              {friends.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  還沒有好友喔，分享你的好友代碼邀請旅伴吧！
                </p>
              ) : (
                friends.map((fr) => {
                  const inTrip = trip.memberUids.includes(fr.uid);
                  return (
                    <div
                      key={fr.uid}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {fr.photoURL ? (
                          <img
                            src={fr.photoURL}
                            alt={fr.displayName}
                            className="w-8 h-8 rounded-full object-cover"
                          />
                        ) : (
                          <span className="w-8 h-8 rounded-full bg-nadeshikoPink text-white font-black text-xs flex items-center justify-center">
                            {fr.displayName.slice(0, 1)}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-700 truncate">
                            {fr.displayName}
                          </p>
                          <p className="text-[10px] text-slate-400 font-mono">{fr.friendCode}</p>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={inTrip}
                        onClick={() => onAddFriendToTrip(fr)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex-none ${
                          inTrip
                            ? 'bg-emerald-50 text-emerald-500 border border-emerald-200'
                            : 'bg-blue-500 text-white hover:bg-blue-600'
                        }`}
                      >
                        {inTrip ? '已在行程' : '+ 加入行程'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
