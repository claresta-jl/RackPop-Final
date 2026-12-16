function escapeHtml(value=""){
 return String(value).replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[char]));
}

const statusClass={
 sold:"status--sold",
 terjual:"status--sold",
 returned:"status--returned",
 return:"status--returned",
 withdrawn:"status--returned",
 ditarik:"status--returned",
 cancelled:"status--returned",
 canceled:"status--returned",
 rejected:"status--returned",
 expired:"status--returned",
 active:"status--active",
 available:"status--active",
 tersedia:"status--active",
 completed:"status--active",
 paid:"status--active",
 lunas:"status--active",
 pending:"status--pending",
 menunggu:"status--pending",
 slowmoving:"status--pending",
 expiring:"status--pending"
};

export function statusBadge(value,label=String(value??"")){
 const variant=statusClass[String(value??"").trim().toLowerCase()]||"status--neutral";
 return `<span class="status ${variant}">${escapeHtml(label)}</span>`;
}

export function welcomeHeader(role,actions){
 const user=JSON.parse(localStorage.getItem("rackpop_user")||"{}");
 const identity=role==="Tenant"?(user.store_name||user.name):user.name;
 const today=new Date().toLocaleDateString("id-ID",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
 return `<section class="welcome-card">
  <div class="welcome-copy">
   <span class="welcome-brand"><img src="/images/logo.png" alt="Logo RackPop" style="width: 100%; height: 100%; object-fit: contain;"></span>
   <div><p class="welcome-eyebrow">Dashboard ${escapeHtml(role)}</p>
    <h1>Selamat datang, ${escapeHtml(identity||role)}!</h1>
    <p class="welcome-date">${escapeHtml(today)}</p>
   </div>
  </div>
  <div class="welcome-actions" aria-label="Aksi cepat">
   ${actions.map(action=>`<button type="button" class="welcome-action" data-dashboard-page="${escapeHtml(action.page)}" data-dashboard-action="${escapeHtml(action.action||"")}">${escapeHtml(action.label)}<span aria-hidden="true">→</span></button>`).join("")}
  </div>
 </section>`;
}
