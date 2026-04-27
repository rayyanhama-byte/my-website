/**
 * 🏢 نظام إدارة الحسابات - الإصدار 2.0
 * متوافق مع Netlify + PWA
 */

// 🔥 إعدادات Firebase
const firebaseConfig = {
    apiKey: "AIzaSyCaEgNFy3jpRJD8qsn4LoeeM7r5HQ1cOMM",
    authDomain: "accounts-system-40031.firebaseapp.com",
    projectId: "accounts-system-40031",
    storageBucket: "accounts-system-40031.firebasestorage.app",
    messagingSenderId: "705918597336",
    appId: "1:705918597336:web:93a2b1e8f98ef687547fad",
    measurementId: "G-93R0RKG7BX"
};

// تهيئة Firebase
firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();

// 📦 المتغيرات العامة
let currentUser = null;
let zimamData = [], branchesData = [], notificationsData = [];
let listeners = { zimam: null, branches: null, notifications: null, branchNotif: null };

// 🔊 دوال الصوت والإشعارات
function playNotificationSound() {
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        const ctx = new AudioContext();
        const osc = ctx.createOscillator(), gain = ctx.createGain();
        osc.connect(gain); gain.connect(ctx.destination);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.15);
        gain.gain.setValueAtTime(0.3, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.4);
        osc.start(); osc.stop(ctx.currentTime + 0.4);
    } catch(e) { console.warn('⚠️ صوت:', e); }
}

function showBrowserNotification(title, body) {
    if ('Notification' in window && Notification.permission === 'granted') {
        try {
            new Notification(title, { body, icon: '🔔', tag: 'accounts', requireInteraction: false });
        } catch(e) { console.warn('⚠️ إشعار:', e); }
    }
}

function requestNotificationPermission() {
    if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission().then(p => {
            if (p === 'granted') showToast('✅ تم تفعيل الإشعارات', 'success');
        });
    }
}

function flashBranchCard() {
    document.querySelectorAll('.section-card, .branch-card').forEach(c => {
        c.classList.add('flash-notification');
        setTimeout(() => c.classList.remove('flash-notification'), 1000);
    });
}

// 🎯 مستمع تنبيهات الفرع
function startBranchNotificationListener(branchId, branchName) {
    if (listeners.branchNotif) { listeners.branchNotif(); listeners.branchNotif = null; }
    
    listeners.branchNotif = db.collection('notifications')
        .where('targetId', '==', branchId)
        .where('isRead', '==', false)
        .orderBy('time', 'desc').limit(3)
        .onSnapshot(snapshot => {
            snapshot.docChanges().forEach(change => {
                if (change.type === 'added') {
                    const data = change.doc.data();
                    playNotificationSound();
                    showBrowserNotification('🔔 تنبيه جديد', data.message || 'تنبيه');
                    showToast(`🔔 ${data.message || 'تنبيه جديد'}`, 'warning');
                    flashBranchCard();
                    setTimeout(() => {
                        db.collection('notifications').doc(change.doc.id).update({ isRead: true }).catch(()=>{});
                    }, 4000);
                }
            });
        }, err => console.warn('⚠️ مستمع:', err));
}

function cleanupListeners() {
    Object.values(listeners).forEach(l => { if(l) { l(); } });
    listeners = { zimam: null, branches: null, notifications: null, branchNotif: null };
}

// 🔄 مستمعي البيانات
function startRealtimeListeners() {
    cleanupListeners();
    
    listeners.zimam = db.collection('zimam').orderBy('createdAt','desc').onSnapshot(snap => {
        zimamData = snap.docs.map(d => ({id:d.id, ...d.data()}));
        if(currentUser?.type==='zimam') renderZimamView();
        if(currentUser?.type==='manager') renderManagerView();
    }, e=>console.error('❌ ذمم:',e));

    listeners.branches = db.collection('branches').orderBy('createdAt','desc').onSnapshot(snap => {
        branchesData = snap.docs.map(d => ({id:d.id, ...d.data()}));
        if(currentUser?.type==='branch') renderBranchView();
        if(currentUser?.type==='manager') { renderManagerView(); populateBranchSelect(); }
    }, e=>console.error('❌ فروع:',e));

    listeners.notifications = db.collection('notifications').orderBy('time','desc').limit(50).onSnapshot(snap => {
        notificationsData = snap.docs.map(d => ({id:d.id, ...d.data()}));
        if(currentUser?.type==='manager') renderNotificationsPanel();
    }, e=>console.error('❌ تنبيهات:',e));
}

// 🔐 تسجيل الدخول
function handleEnterKey(e) { if(e.key==='Enter') { e.preventDefault(); handleLogin(); } }

document.addEventListener('DOMContentLoaded', () => {
    const lt = document.getElementById('loginType');
    if(lt) lt.addEventListener('change', function() {
        const bg = document.getElementById('branchSelectGroup');
        if(bg) bg.style.display = this.value==='branch'?'block':'none';
        if(this.value==='branch') populateBranchSelect();
    });
    const pw = document.getElementById('loginPassword');
    if(pw) pw.addEventListener('keypress', handleEnterKey);
    
    // تبويبات
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', function(e) {
            e.preventDefault();
            document.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(c=>c.classList.remove('active'));
            this.classList.add('active');
            document.getElementById(this.dataset.tab).classList.add('active');
        });
    });
});

function populateBranchSelect() {
    const sel = document.getElementById('branchLoginSelect');
    if(!sel) return;
    if(!branchesData.length) { sel.innerHTML='<option value="">جاري التحميل...</option>'; return; }
    sel.innerHTML = '<option value="">اختر فرعاً</option>' + 
        branchesData.map(b=>`<option value="${b.id}">${escapeHtml(b.name||'بدون اسم')}</option>`).join('');
}

function handleLogin() {
    const type = document.getElementById('loginType')?.value;
    const pass = document.getElementById('loginPassword')?.value.trim();
    const branchSel = document.getElementById('branchLoginSelect');
    
    if(!type || !pass) { showToast('❌ أكمل البيانات','error'); return; }
    
    if(type==='manager' && pass==='123') {
        currentUser = {type:'manager', name:'المدير العام'}; proceedWithLogin();
    } else if(type==='zimam' && pass==='123') {
        currentUser = {type:'zimam', name:'فرع الذمم'}; proceedWithLogin();
    } else if(type==='branch') {
        const bid = branchSel?.value;
        if(!bid) { showToast('❌ اختر فرعاً','error'); return; }
        const br = branchesData.find(b=>b.id===bid);
        if(br && pass===br.password) {
            currentUser = {type:'branch', name:br.name, id:br.id}; proceedWithLogin();
        } else { showToast('❌ بيانات غير صحيحة','error'); }
    } else { showToast('❌ كلمة المرور خطأ','error'); }
}

function proceedWithLogin() {
    document.getElementById('loginPage').style.display='none';
    document.getElementById('dashboard').style.display='block';
    
    const ur = document.getElementById('userRole'), un = document.getElementById('userName');
    if(ur) ur.textContent = {manager:'👑 مدير', zimam:'💰 ذمم', branch:'🏪 فرع'}[currentUser.type]||'مستخدم';
    if(un) un.textContent = currentUser.name;
    
    ['managerView','zimamView','branchView'].forEach(v => {
        const el = document.getElementById(v);
        if(el) el.style.display = (v.replace('View','')===currentUser.type)?'block':'none';
    });
    
    startRealtimeListeners();
    if(currentUser?.type==='branch') {
        setTimeout(requestNotificationPermission, 1000);
    }
    showToast(`مرحباً ${currentUser.name} 👋`, 'success');
}

function handleLogout() {
    cleanupListeners(); currentUser = null;
    document.getElementById('dashboard').style.display='none';
    document.getElementById('loginPage').style.display='flex';
    const pw = document.getElementById('loginPassword'); if(pw) pw.value='';
    showToast('✅ تم الخروج', 'success');
}

// 👑 عرض المدير
function renderManagerView() {
    const tL = zimamData.filter(z=>z.type==='lana').reduce((s,z)=>s+(parseFloat(z.balance)||0),0);
    const tA = zimamData.filter(z=>z.type==='alayna').reduce((s,z)=>s+(parseFloat(z.balance)||0),0);
    const tB = branchesData.reduce((s,b)=>s+(parseFloat(b.balance)||0),0);
    
    safeSetText('totalLana', formatNumber(tL));
    safeSetText('totalAlayna', formatNumber(tA));
    safeSetText('totalBranches', formatNumber(tB));
    safeSetText('grandTotal', formatNumber(tL-tA+tB));
    
    safeSetText('statZimamCount', zimamData.length);
    safeSetText('statBranchCount', branchesData.length);
    safeSetText('statNotUpdated', branchesData.filter(b=>!b.lastUpdate).length);
    safeSetText('statNotifications', notificationsData.filter(n=>!n.isRead).length);
    
    renderBranchesGrid(branchesData);
    renderManagerZimamTable(zimamData);
    renderNotificationsPanel();
}

function renderBranchesGrid(branches) {
    const g = document.getElementById('branchesGrid'); if(!g) return;
    if(!branches?.length) {
        g.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">
            <div class="empty-icon">🏪</div><p>لا توجد فروع</p>
            <button class="btn btn-primary btn-sm" onclick="openAddBranchModal()" style="margin-top:15px;">➕ إضافة</button>
        </div>`; return;
    }
    g.innerHTML = branches.map(b => {
        const upd = !!b.lastUpdate;
        const nm = escapeHtml(b.name||'بدون اسم'), id = escapeHtml(b.id||'');
        const dt = b.lastUpdate?.seconds ? new Date(b.lastUpdate.seconds*1000).toLocaleString('ar-SA') : 'لم يُحدَّث';
        return `<div class="branch-card">
            <div class="branch-name">🏪 ${nm} <span class="branch-status ${upd?'status-updated':'status-not-updated'}">${upd?'✅':'⏳'}</span></div>
            <div class="branch-balance">${formatNumber(b.balance||0)}</div>
            <div style="font-size:13px;color:var(--text-light)">الرصيد</div>
            <div class="branch-update-date">📅 ${dt}</div>
            <div class="branch-actions">
                <button class="btn btn-danger btn-sm" onclick="confirmDeleteBranch('${id}','${nm}')">🗑️</button>
                <button class="btn btn-outline btn-sm" onclick="notifyBranch('${id}','${nm}')">🔔</button>
            </div>
        </div>`;
    }).join('');
}

function renderManagerZimamTable(zimam) {
    const c = document.getElementById('managerZimamTable'); if(!c) return;
    if(!zimam?.length) { c.innerHTML='<div class="empty-state"><div class="empty-icon">💰</div><p>لا توجد ذمم</p></div>'; return; }
    c.innerHTML = `<div style="overflow-x:auto;"><table class="zimam-table"><thead><tr><th>#</th><th>الاسم</th><th>النوع</th><th>الرصيد</th><th>التاريخ</th></tr></thead><tbody>
    ${zimam.map((z,i)=>{
        const tl = z.type==='lana'?'💚 لنا':'❤️ علينا', tc = z.type==='lana'?'type-lana':'type-alayna';
        const bc = z.type==='lana'?'balance-positive':'balance-negative';
        const ds = z.createdAt?.seconds ? new Date(z.createdAt.seconds*1000).toLocaleString('ar-SA') : '-';
        return `<tr><td>${i+1}</td><td style="font-weight:600">${escapeHtml(z.name||'')}</td>
        <td><span class="type-badge ${tc}">${tl}</span></td><td class="${bc}">${formatNumber(z.balance)}</td>
        <td style="font-size:12px;color:var(--text-light)">${ds}</td></tr>`;
    }).join('')}</tbody></table></div>`;
}

function renderNotificationsPanel() {
    const p = document.getElementById('notificationsPanel'); if(!p) return;
    if(!notificationsData?.length) { p.innerHTML='<div class="empty-state"><div class="empty-icon">🔔</div><p>لا توجد تنبيهات</p></div>'; return; }
    p.innerHTML = `<div class="notif-list">${notificationsData.map(x=>{
        const ts = x.time?.seconds ? new Date(x.time.seconds*1000).toLocaleString('ar-SA') : '-';
        const uc = !x.isRead?'unread':'';
        return `<div class="notif-item ${uc}"><div class="notif-icon">🔔</div>
        <div class="notif-text"><strong>${escapeHtml(x.target||'')}</strong><br>
        <span style="font-size:13px;color:var(--text-light)">${escapeHtml(x.message||'')}</span></div>
        <div class="notif-time">${ts}</div></div>`;
    }).join('')}</div>`;
}

// 🏪 الفروع
function openAddBranchModal() {
    const m = document.getElementById('addBranchModal');
    if(m) m.classList.add('active');
    ['newBranchName','newBranchPassword'].forEach(id=>{const i=document.getElementById(id); if(i)i.value='';});
}
function closeAddBranchModal() { const m=document.getElementById('addBranchModal'); if(m)m.classList.remove('active'); }

function addBranch() {
    const nm = document.getElementById('newBranchName')?.value.trim();
    const ps = document.getElementById('newBranchPassword')?.value.trim();
    if(!nm) { showToast('⚠️ أدخل اسم الفرع','warning'); return; }
    if(!ps || ps.length<4) { showToast('⚠️ كلمة المرور 4 أحرف+','warning'); return; }
    
    const btn = event?.target; if(btn) btn.disabled=true;
    db.collection('branches').add({name:nm, balance:0, lastUpdate:null, password:ps, createdAt:firebase.firestore.Timestamp.now()})
    .then(()=>{ closeAddBranchModal(); showToast(`✅ أضيف "${escapeHtml(nm)}"`,'success'); })
    .catch(e=>showToast('❌ '+e.message,'error'))
    .finally(()=>{ if(btn)btn.disabled=false; });
}

function confirmDeleteBranch(id, name) {
    const cm = document.getElementById('deleteConfirm'), dm = document.getElementById('deleteMessage'), cb = document.getElementById('confirmDeleteBtn');
    if(!cm||!dm||!cb) return;
    dm.textContent = `حذف "${escapeHtml(name)}" نهائياً؟`;
    cm.classList.add('active');
    const nb = cb.cloneNode(true); cb.parentNode.replaceChild(nb, cb);
    nb.onclick = () => { deleteBranch(id); closeDeleteConfirm(); };
}
function deleteBranch(id) {
    db.collection('branches').doc(id).delete()
    .then(()=>showToast('✅ تم الحذف','success')).catch(e=>showToast('❌ '+e.message,'error'));
}
function closeDeleteConfirm() { const m=document.getElementById('deleteConfirm'); if(m)m.classList.remove('active'); }

function notifyBranch(id, name) {
    if(!id||!name) { showToast('⚠️ بيانات ناقصة','warning'); return; }
    
    // ⬇️ ⬇️ ⬇️ استبدل الكود القديم بهذا الكود الجديد ⬇️ ⬇️ ⬇️
    
    // 1️⃣ تحضير بيانات الإشعار المتقدم
    const notificationPayload = {
        // جزء العرض (يظهر للمستخدم)
        notification: {
            title: '🔔 تنبيه من نظام الحسابات',
            body: 'يرجى تحديث رصيد الفرع في أقرب وقت',
            icon: '/icons/icon-192.png',
            click_action: '/?view=branch&id=' + id  // ← الرابط الذي يفتح عند النقر
        },
        // جزء البيانات (يصل للكود للتعامل معه)
         {
            targetId: id,
            targetName: name,
            type: 'balance_update',
            sender: currentUser?.name || 'النظام',
            timestamp: Date.now().toString(),
            priority: 'high',  // ← أولوية عالية لتسليم أسرع
            // ⬇️ ⬇️ ⬇️ إضافة الأزرار التفاعلية ⬇️ ⬇️ ⬇️
            actions: [
                { action: 'open', title: '📂 فتح الفرع' },
                { action: 'dismiss', title: '❌ لاحقاً' }
            ]
        },
        // إعدادات أندرويد المحددة
        android: {
            priority: 'high',
            notification: {
                channelId: 'accounts_channel',  // ← قناة مخصصة (مهم لأندرويد 8+)
                sound: 'default',
                clickAction: 'FLUTTER_NOTIFICATION_CLICK'
            }
        }
    };
    
    // 2️⃣ إرسال الإشعار عبر Firebase (من خلال Cloud Function في الإنتاج)
    // ⚠️ ملاحظة: الإرسال المباشر من المتصفح محدود، هذا للعرض
    
    // 3️⃣ إنشاء سجل في قاعدة البيانات (للعرض في لوحة المدير)
    db.collection('notifications').add({ 
        target: name, 
        targetId: id,
        message: notificationPayload.notification.body,
        time: firebase.firestore.Timestamp.now(),
        isRead: false,
        type: 'balance_update',
        sender: currentUser?.name || 'المدير',
        sentVia: 'fcm_advanced',
        // ⬇️ حفظ البيانات الإضافية للتعامل معها لاحقاً ⬇️
         notificationPayload.data
    })
    .then(() => showToast(`✅ أُرسل تنبيه متقدم لـ "${escapeHtml(name)}" 🔔`,'success'))
    .catch(e => showToast('❌ خطأ: ' + (e.message || 'فشل الإرسال'), 'error'));
}

function sendBulkNotifications() {
    const nu = branchesData.filter(b=>!b.lastUpdate);
    if(!nu.length) { showToast('✅ جميع الفروع محدَّثة','success'); return; }
    if(!confirm(`إرسال تنبيهات لـ ${nu.length} فرع؟`)) return;
    const batch = db.batch();
    nu.forEach(b=>{const r=db.collection('notifications').doc(); batch.set(r,{target:b.name,targetId:b.id,message:'⚠️ عاجل: حدّث الرصيد',time:firebase.firestore.Timestamp.now(),isRead:false,type:'urgent_update',sender:currentUser?.name||'المدير'});});
    batch.commit().then(()=>showToast(`✅ أُرسل لـ ${nu.length} فرع`,'success')).catch(e=>showToast('❌ '+e.message,'error'));
}

// 💰 الذمم
function renderZimamView() {
    const lT = zimamData.filter(z=>z.type==='lana').reduce((s,z)=>s+(parseFloat(z.balance)||0),0);
    const aT = zimamData.filter(z=>z.type==='alayna').reduce((s,z)=>s+(parseFloat(z.balance)||0),0);
    safeSetText('zimamLanaTotal', formatNumber(lT));
    safeSetText('zimamAlaynaTotal', formatNumber(aT));
    safeSetText('zimamNetTotal', formatNumber(lT-aT));
    renderZimamTable(zimamData);
}

function addZimam() {
    const nm = document.getElementById('zimamName')?.value.trim();
    const tp = document.getElementById('zimamType')?.value;
    const am = parseFloat(document.getElementById('zimamAmount')?.value);
    if(!nm) { showToast('⚠️ أدخل الاسم','warning'); return; }
    if(isNaN(am)||am<0) { showToast('⚠️ مبلغ صحيح ≥ 0','warning'); return; }
    
    const btn = event?.target; if(btn) btn.disabled=true;
    db.collection('zimam').add({name:nm, type:tp, balance:am, createdAt:firebase.firestore.Timestamp.now()})
    .then(()=>{ ['zimamName','zimamAmount'].forEach(id=>{const i=document.getElementById(id); if(i)i.value='';}); showToast(`✅ أضيف "${escapeHtml(nm)}"`,'success'); })
    .catch(e=>showToast('❌ '+e.message,'error'))
    .finally(()=>{ if(btn)btn.disabled=false; });
}

function renderZimamTable(zimam) {
    const c = document.getElementById('zimamTableContainer'); if(!c) return;
    if(!zimam?.length) { c.innerHTML='<div class="empty-state"><div class="empty-icon">💰</div><p>لا توجد ذمم</p></div>'; return; }
    c.innerHTML = `<div style="overflow-x:auto;"><table class="zimam-table"><thead><tr><th>#</th><th>الاسم</th><th>النوع</th><th>الرصيد</th><th>تحديث</th><th>حذف</th></tr></thead><tbody>
    ${zimam.map((z,i)=>{
        const tl=z.type==='lana'?'💚 لنا':'❤️ علينا', tc=z.type==='lana'?'type-lana':'type-alayna';
        const bc=z.type==='lana'?'balance-positive':'balance-negative';
        const si=escapeHtml(z.id||''), sn=escapeHtml(z.name||'');
        return `<tr><td>${i+1}</td><td style="font-weight:600">${sn}</td><td><span class="type-badge ${tc}">${tl}</span></td>
        <td class="${bc}">${formatNumber(z.balance)}</td>
        <td><div class="update-row"><input type="number" id="zimam-update-${si}" placeholder="جديد" min="0" step="0.01"><button class="btn btn-primary btn-sm" onclick="updateZimamBalance('${si}')">🔄</button></div></td>
        <td><button class="btn btn-danger btn-sm" onclick="confirmDeleteZimam('${si}','${sn}')">🗑️</button></td></tr>`;
    }).join('')}</tbody></table></div>`;
}

function updateZimamBalance(id) {
    const inp = document.getElementById(`zimam-update-${id}`); if(!inp) return;
    const nb = parseFloat(inp.value);
    if(isNaN(nb)||nb<0) { showToast('⚠️ مبلغ صحيح ≥ 0','warning'); inp.focus(); return; }
    const btn = inp.nextElementSibling; if(btn) btn.disabled=true;
    db.collection('zimam').doc(id).update({balance:nb})
    .then(()=>{ inp.value=''; showToast('✅ تم التحديث','success'); })
    .catch(e=>showToast('❌ '+e.message,'error'))
    .finally(()=>{ if(btn)btn.disabled=false; });
}

function confirmDeleteZimam(id, name) {
    const cm=document.getElementById('deleteConfirm'), dm=document.getElementById('deleteMessage'), cb=document.getElementById('confirmDeleteBtn');
    if(!cm||!dm||!cb) return;
    dm.textContent = `حذف "${escapeHtml(name)}"؟`; cm.classList.add('active');
    const nb = cb.cloneNode(true); cb.parentNode.replaceChild(nb, cb);
    nb.onclick = () => { deleteZimam(id); closeDeleteConfirm(); };
}
function deleteZimam(id) {
    db.collection('zimam').doc(id).delete().then(()=>showToast('✅ حُذفت','success')).catch(e=>showToast('❌ '+e.message,'error'));
}

// 🏪 فرع الصندوق
function renderBranchView() {
    if(!currentUser?.id) return;
    const br = branchesData.find(b=>b.id===currentUser.id); if(!br) { showToast('⚠️ لم يُعثَر على الفرع','warning'); return; }
    safeSetText('currentBranchName', br.name||'فرع');
    const bi = document.getElementById('branchBalanceInput'); if(bi) bi.value = br.balance||0;
    const lt = br.lastUpdate?.seconds ? new Date(br.lastUpdate.seconds*1000).toLocaleString('ar-SA') : 'لم يُحدَّث';
    safeSetText('branchLastUpdate', '📅 '+lt);
    startBranchNotificationListener(br.id, br.name);
    if(!sessionStorage.getItem('notifReq')) { requestNotificationPermission(); sessionStorage.setItem('notifReq','1'); }
}

function updateBranchBalance() {
    if(!currentUser?.id) { showToast('⚠️ سجّل الدخول أولاً','warning'); return; }
    const bi = document.getElementById('branchBalanceInput'), nb = parseFloat(bi?.value);
    if(isNaN(nb)||nb<0) { showToast('⚠️ رصيد صحيح ≥ 0','warning'); bi?.focus(); return; }
    const btn = event?.target; if(btn) btn.disabled=true;
    db.collection('branches').doc(currentUser.id).update({balance:nb, lastUpdate:firebase.firestore.Timestamp.now()})
    .then(()=>{ const le=document.getElementById('branchLastUpdate'); if(le)le.textContent='📅 '+new Date().toLocaleString('ar-SA'); showToast('✅ حُفِظ','success'); })
    .catch(e=>showToast('❌ '+e.message,'error'))
    .finally(()=>{ if(btn)btn.disabled=false; });
}

// 🎛️ أدوات
function formatNumber(n) { return (parseFloat(n)||0).toLocaleString('ar-SA',{minimumFractionDigits:0,maximumFractionDigits:2}); }

function showToast(msg, type='') {
    const c = document.getElementById('toastContainer'); if(!c) { console.log('🔔',msg); return; }
    const t = document.createElement('div'); t.className=`toast ${type}`; t.textContent=msg; t.setAttribute('role','alert');
    c.appendChild(t);
    setTimeout(()=>{ if(t.parentNode){ t.style.opacity='0'; t.style.transform='translateY(-10px)'; setTimeout(()=>t.parentNode?.removeChild(t),400); } }, 3000);
}

function safeSetText(id, txt) { const el=document.getElementById(id); if(el) el.textContent=txt; }

function escapeHtml(t) {
    if(typeof t!=='string') return '';
    const m={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'};
    return t.replace(/[&<>"']/g, x=>m[x]);
}

// ================== 📱 إنشاء قناة إشعارات لأندرويد ==================
/**
 * هذه الدالة تُنشئ قناة إشعارات مخصصة لأندرويد
 * ضرورية للإشعارات ذات الأولوية العالية
 */
async function createAndroidNotificationChannel() {
    if ('serviceWorker' in navigator && 'PushManager' in window) {
        try {
            const registration = await navigator.serviceWorker.ready;
            
            // إرسال طلب إنشاء القناة للـ Service Worker
            if (registration.active) {
                registration.active.postMessage({
                    action: 'createChannel',
                     {
                        channelId: 'accounts_channel',
                        channelName: 'تنبيهات الحسابات',
                        channelDescription: 'إشعارات تحديث الأرصدة والتنبيهات المالية',
                        importance: 'high',  // عالي = صوت + اهتزاز + ظهور فوري
                        visibility: 'public'
                    }
                });
            }
        } catch (error) {
            console.warn('⚠️ لم يتم إنشاء قناة أندرويد:', error);
        }
    }
}

// استدعاء الدالة عند تحميل الصفحة (بعد تفاعل المستخدم)
document.addEventListener('DOMContentLoaded', () => {
    // تأخير التنفيذ حتى يتفاعل المستخدم مع الصفحة (مطلوب لبعض المتصفحات)
    document.body.addEventListener('click', () => {
        createAndroidNotificationChannel();
    }, { once: true }); // تُنفذ مرة واحدة فقط
});



// 🌍 تسجيل الدوال عالمياً
['handleLogin','handleLogout','handleEnterKey','openAddBranchModal','closeAddBranchModal','addBranch','confirmDeleteBranch','deleteBranch','closeDeleteConfirm','notifyBranch','sendBulkNotifications','addZimam','updateZimamBalance','confirmDeleteZimam','deleteZimam','updateBranchBalance','playNotificationSound','showBrowserNotification','showToast'].forEach(fn=>{ if(typeof window[fn]==='function') window[fn]=window[fn]; });

console.log('🏢 النظام جاهز • Netlify+PWA');