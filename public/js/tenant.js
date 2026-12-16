import {api,toast} from "./api.js";
import {statusBadge,welcomeHeader} from "./ui.js";

const nav=document.getElementById("mainNav"),content=document.getElementById("content"),title=document.getElementById("pageTitle");
const fmt=new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR"});
const categories=["Photocard","Album","Merch","Accessory","General"];
const escapeHtml=(v="")=>String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
const formatDate=value=>{
 if(!value)return "-";
 const date=new Date(value);
 return Number.isNaN(date.getTime())?"-":date.toLocaleDateString("id-ID",{day:"2-digit",month:"short",year:"numeric",timeZone:"UTC"});
};
function daysRemaining(value){
 if(!value)return null;
 const end=new Date(value);
 if(Number.isNaN(end.getTime()))return null;
 const endDay=Date.UTC(end.getFullYear(),end.getMonth(),end.getDate());
 const today=new Date();
 const todayDay=Date.UTC(today.getFullYear(),today.getMonth(),today.getDate());
 return Math.ceil((endDay-todayDay)/86400000);
}
const dialog=document.createElement("dialog");
dialog.className="edit-dialog";
document.body.appendChild(dialog);
let currentPage="dashboard";

function cards(items){return `<div class="grid cards">${items.map(x=>`<div class="card"><h3>${x.label}</h3><div class="metric">${x.value}</div></div>`).join("")}</div>`}
function table(rows,cols,empty="Tidak ada data."){
 if(!rows?.length)return `<div class="card empty-state">${escapeHtml(empty)}</div>`;
 return `<div class="table-wrap"><table><thead><tr>${cols.map(c=>`<th>${c.label}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr>${cols.map(c=>`<td>${c.render?c.render(r):escapeHtml(r[c.key]??"")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
function status(v){return statusBadge(v)}
function renderSummary(d){
 return cards([{label:"Sewa Aktif",value:d.active_rentals||0},{label:"Barang Available",value:d.available_items||0},
  {label:"Barang Terjual",value:d.sold_items||0},{label:"Saldo Aktif",value:fmt.format(d.total_balance||0)},
  {label:"Saldo Siap Cair",value:fmt.format(d.unclaimed_balance||0)}]);
}
function showDialog(heading,body,onSubmit){
 dialog.innerHTML=`<form method="dialog" class="dialog-close"><button class="btn" aria-label="Tutup">Tutup</button></form>
  <h2>${escapeHtml(heading)}</h2><form id="dialogForm" class="form-grid">${body}<div class="form-actions"><button type="button" class="btn" data-cancel>Batal</button><button type="submit" class="btn-primary">Simpan</button></div></form>`;
 dialog.showModal();
 dialog.querySelector(".dialog-close").addEventListener("submit",e=>{e.preventDefault();dialog.close();});
 dialog.querySelector("[data-cancel]").onclick=()=>dialog.close();
 dialog.querySelector("#dialogForm").onsubmit=async e=>{
  e.preventDefault();
  try{const result=await onSubmit(Object.fromEntries(new FormData(e.currentTarget)));dialog.close();toast(result||"Perubahan berhasil disimpan.");await load(currentPage);}
  catch(error){toast(error.message,"error");}
 };
}
function confirmPayout(row,profile){
 return new Promise(resolve=>{
  if(dialog.open)dialog.close();
  dialog.returnValue="";
  dialog.innerHTML=`<button type="button" class="dialog-dismiss" aria-label="Tutup" data-cancel>×</button>
   <h2>Konfirmasi penarikan saldo</h2>
   <div class="confirmation-details">
    <p><strong>Barang:</strong> ${escapeHtml(row.item_name||"Barang terjual")}</p>
    <p><strong>Nominal bersih:</strong> ${fmt.format(row.tenant_earning||0)}</p>
    <p><strong>Bank tujuan:</strong> ${escapeHtml(profile.bank_name||"Belum diatur")}</p>
    <p><strong>Nomor rekening:</strong> ${escapeHtml(profile.bank_account||"Belum diatur")}</p>
   </div>
   <div class="dialog-actions"><button type="button" class="btn" data-cancel>Batal</button>
    <button type="button" class="btn-primary" data-confirm>Ya, Ajukan Pencairan</button></div>`;
  const finish=confirmed=>{dialog.close(confirmed?"confirm":"cancel");};
  dialog.onclose=()=>{dialog.onclose=null;resolve(dialog.returnValue==="confirm");};
  dialog.querySelectorAll("[data-cancel]").forEach(button=>button.onclick=()=>finish(false));
  dialog.querySelector("[data-confirm]").onclick=()=>finish(true);
  dialog.showModal();
 });
}
function bind(selector,handler){
 content.querySelectorAll(selector).forEach(el=>el.addEventListener("click",async event=>{
  event.preventDefault();
  try{await handler(el);await load(currentPage);}catch(error){toast(error.message,"error");}
 }));
}
function rentalOptions(rentals,selected){
 return rentals.map(r=>`<option value="${r.rental_id}" ${Number(selected)===r.rental_id?"selected":""}>${escapeHtml(r.rack_code)} — ${escapeHtml(r.allowed_category)} (komisi ${escapeHtml(r.commission_rate)}%)</option>`).join("");
}
function groupOptions(groups,selected){
 return `<option value="" ${Number(selected)>0?"":"selected"}>-- Tanpa Grup / Umum --</option>`+groups.map(g=>`<option value="${g.group_id}" ${Number(selected)===g.group_id?"selected":""}>${escapeHtml(g.group_name)}</option>`).join("");
}
function categoryOptions(selected){
 return categories.map(c=>`<option value="${c}" ${c===selected?"selected":""}>${c}</option>`).join("");
}
function pricePreview(form,rentals){
 const rental=rentals.find(r=>r.rental_id===Number(form.elements.rental_id.value));
 const base=Number(form.elements.base_price.value)||0;
 const rate=Number(rental?.commission_rate)||0;
 const selling=rate<100?Math.ceil(base/(1-rate/100)*100)/100:0;
 const out=form.querySelector("[data-price-preview]");
 if(out)out.textContent=`Harga jual otomatis: ${fmt.format(selling)} (komisi ${rate}%)`;
 const category=form.elements.category;
 const allowed=rental?.allowed_category;
 Array.from(category.options).forEach(option=>{option.disabled=Boolean(allowed&&allowed!=="General"&&option.value!==allowed);});
 if(allowed&&allowed!=="General"&&category.value!==allowed)category.value=allowed;
}
const pages={
 dashboard:async()=>{
  title.textContent="Dashboard Tenant";
  const [dashboard,rentals,items]=await Promise.all([
   api("/tenant/dashboard"),api("/tenant/rentals"),api("/tenant/items")
  ]);
  const activeRentals=rentals.filter(r=>r.status==="Active");
  const recentItems=items.slice(0,5);
  const rentalCards=activeRentals.map(r=>{
   const days=daysRemaining(r.end_date);
   const urgency=days==null||days>5?"safe":days<=0?"danger":"warning";
   const remaining=days==null?"Tanggal akhir belum tersedia":days<=0?"Berakhir hari ini":`${days} hari lagi`;
   return `<article class="rental-summary-card">
    <div><span class="rental-rack-code">${escapeHtml(r.rack_code)}</span>${statusBadge(r.status)}</div>
    <p>${escapeHtml(r.allowed_category||"Kategori umum")} · ${escapeHtml(r.zone_location||"-")}</p>
    <div class="rental-days rental-days--${urgency}"><strong>${escapeHtml(remaining)}</strong><span>Kontrak berakhir ${formatDate(r.end_date)}</span></div>
   </article>`;
  }).join("");
  content.innerHTML=welcomeHeader("Tenant",[
   {label:"Tambah Barang Titipan",page:"items",action:"add-item"},
   {label:"Tarik Saldo",page:"wallet"}
  ])+renderSummary(dashboard)+`<div class="dashboard-grid">
   <section class="dashboard-panel card"><div class="dashboard-panel-heading"><div><p class="panel-kicker">Kontrak aktif</p><h2>Ringkasan Rak Sewaan</h2></div><span class="panel-count">${activeRentals.length}</span></div>
    ${rentalCards||`<div class="dashboard-empty"><span class="empty-icon">⌂</span><h3>Belum ada rak aktif</h3><p>Ajukan sewa rak untuk mulai menitipkan barang.</p><button class="btn-primary" type="button" data-dashboard-page="rentals">Sewa Rak Sekarang</button></div>`}
   </section>
   <section class="dashboard-panel card"><div class="dashboard-panel-heading"><div><p class="panel-kicker">Aktivitas terbaru</p><h2>Barang Titipan Terbaru</h2></div><span class="panel-count">${items.length}</span></div>
    ${table(recentItems,[{key:"item_name",label:"Barang"},{key:"selling_price",label:"Harga",render:r=>fmt.format(r.selling_price||0)},
     {key:"status",label:"Sisa Stok",render:r=>`${["Available","Active","Tersedia"].includes(r.status)?"1":"0"} pcs`},
     {key:"status",label:"Status",render:r=>statusBadge(r.status,r.status==="Returned"||r.status==="Withdrawn"?"Ditarik":r.status==="Available"?"Tersedia":r.status)}],
     "Belum ada barang titipan.")}
   </section>
  </div>`;
  content.querySelectorAll("[data-dashboard-page]").forEach(button=>{
   button.onclick=async()=>{
    await load(button.dataset.dashboardPage);
    if(button.dataset.dashboardAction==="add-item")document.getElementById("addItem")?.click();
   };
  });
 },
 rentals:async()=>{
  title.textContent="Ajukan & Kelola Sewa Rak";
  const [available,rentals,dashboard]=await Promise.all([api("/tenant/rentals/available-racks"),api("/tenant/rentals"),api("/tenant/dashboard")]);
  const active=rentals.filter(r=>r.status==="Active");
  content.innerHTML=renderSummary(dashboard)+`<h2>Ajukan Sewa Rak</h2>
   <form id="rentalForm" class="card form-grid">
    <label>Rak tersedia<select name="rack_id" required>${available.map(r=>`<option value="${r.rack_id}" data-monthly="${r.monthly_fee}">${escapeHtml(r.rack_code)} — ${escapeHtml(r.zone_location)} / ${escapeHtml(r.allowed_category)} (${fmt.format(r.monthly_fee)}/bulan)</option>`).join("")}</select></label>
    <label>Tanggal mulai<input name="start_date" type="date" required></label><label>Tanggal akhir<input name="end_date" type="date" required></label>
    <div class="price-preview" id="rentalEstimate">Pilih rak dan tanggal untuk melihat estimasi biaya.</div>
    <button class="btn-primary" ${available.length?"":"disabled"}>Ajukan Sewa</button>
   </form><h2>Riwayat Sewa</h2>`+
   table(rentals,[{key:"rack_code",label:"Rak"},{key:"allowed_category",label:"Kategori"},
    {key:"start_date",label:"Mulai",render:r=>formatDate(r.start_date)},
    {key:"end_date",label:"Berakhir",render:r=>formatDate(r.end_date)},{key:"rental_fee",label:"Biaya",render:r=>fmt.format(r.rental_fee||0)},
    {key:"status",label:"Status",render:r=>status(r.status)},
    {key:"rental_id",label:"Aksi",render:r=>r.status==="Pending"?`<button class="btn btn-danger" data-cancel-rental="${r.rental_id}">Batalkan</button>`:
     r.status==="Active"?`<button class="btn btn-cancel-rental" data-cancel-active-rental="${r.rental_id}">Ajukan Batal Sewa</button>`:"-"}],
    "Belum ada pengajuan sewa. Rak yang tersedia dapat diajukan melalui formulir di atas.");
  const form=document.getElementById("rentalForm");
  const estimate=()=>{
   const rack=form.elements.rack_id.selectedOptions[0];
   const start=new Date(`${form.elements.start_date.value}T00:00:00`);
   const end=new Date(`${form.elements.end_date.value}T00:00:00`);
   if(!form.elements.start_date.value||!form.elements.end_date.value||end<=start){document.getElementById("rentalEstimate").textContent="Pilih tanggal akhir setelah tanggal mulai.";return;}
   const monthDifference=(end.getFullYear()-start.getFullYear())*12+(end.getMonth()-start.getMonth());
   const months=Math.max(1,monthDifference+(end.getDate()>start.getDate()?1:0));
   document.getElementById("rentalEstimate").textContent=`Estimasi ${months} bulan: ${fmt.format(Number(rack.dataset.monthly)*months)}`;
  };
  form.addEventListener("input",estimate);form.addEventListener("change",estimate);
  form.onsubmit=async e=>{
   e.preventDefault();
   try{const result=await api("/tenant/rentals",{method:"POST",body:JSON.stringify(Object.fromEntries(new FormData(form)))});
    toast(`Pengajuan sewa terkirim. Estimasi biaya ${fmt.format(result.rental_fee)}.`);await load("rentals");
   }catch(error){toast(error.message,"error");}
  };
  bind("[data-cancel-rental]",el=>api(`/tenant/rentals/${el.dataset.cancelRental}`,{method:"PUT",body:JSON.stringify({action:"cancel"})}).then(()=>toast("Pengajuan sewa dibatalkan.")));
  bind("[data-cancel-active-rental]",async el=>{
   if(!confirm("Yakin ingin membatalkan sewa rak ini sebelum masa berakhir? Biaya sewa tidak dapat dikembalikan dan seluruh sisa barang aktif di rak ini akan otomatis ditarik (status Returned)."))return;
   await api(`/tenant/rentals/${el.dataset.cancelActiveRental}/cancel`,{method:"PUT"});
   toast("Sewa rak dibatalkan dan sisa barang ditandai Returned.");
  });
 },
 items:async()=>{
  title.textContent="Kelola Barang Titipan";
  const [rows,rentals,groups,dashboard]=await Promise.all([api("/tenant/items"),api("/tenant/rentals"),api("/tenant/groups"),api("/tenant/dashboard")]);
  const active=rentals.filter(r=>r.status==="Active");
  content.innerHTML=renderSummary(dashboard)+`<div class="section-heading"><h2>Barang Titipan</h2><button class="btn-primary" id="addItem" ${active.length?"":"disabled"}>Tambah Barang</button></div>`+
   (!active.length?`<div class="card notice">Untuk mendaftarkan barang, Anda harus memiliki sewa rak berstatus Active.</div>`:"")+
   table(rows,[{key:"item_name",label:"Barang"},{key:"member_name",label:"Member"},{key:"group_name",label:"Grup"},
    {key:"rack_code",label:"Rak"},{key:"category",label:"Kategori"},{key:"base_price",label:"Harga Dasar",render:r=>fmt.format(r.base_price||0)},
    {key:"selling_price",label:"Harga Jual",render:r=>fmt.format(r.selling_price||0)},{key:"status",label:"Status",render:r=>status(r.status)},
    {key:"item_id",label:"Aksi",render:r=>`<div class="actions">${["Pending","Available"].includes(r.status)?`<button class="btn" data-edit-item="${r.item_id}">Ubah</button>`:""}
     ${r.status==="Pending"?`<button class="btn btn-danger" data-delete-item="${r.item_id}">Hapus</button>`:""}
     ${r.status==="Available"?`<button class="btn btn-danger" data-recall-item="${r.item_id}">Tarik Barang</button>`:""}</div>`}]);
  function openItemForm(row){
   showDialog(row?"Ubah barang titipan":"Tambah barang titipan",`
    <label>Rak sewa aktif<select name="rental_id" required>${rentalOptions(active,row?.rental_id)}</select></label>
    <label>Grup<select name="group_id">${groupOptions(groups,row?.group_id)}</select></label>
    <label>Nama barang<input name="item_name" value="${escapeHtml(row?.item_name||"")}" required></label>
    <label>Nama member<input name="member_name" value="${escapeHtml(row?.member_name||"")}"></label>
    <label>Kategori<select name="category" required>${categoryOptions(row?.category||"Photocard")}</select></label>
    <label>Kondisi<input name="condition_grade" value="${escapeHtml(row?.condition_grade||"")}"></label>
    <label>Harga dasar / pendapatan tenant<input name="base_price" type="number" min=".01" step=".01" value="${row?.base_price||""}" required></label>
    <div class="price-preview" data-price-preview></div>`,
    async data=>{
     await api(row?`/tenant/items/${row.item_id}`:"/tenant/items",{method:row?"PUT":"POST",body:JSON.stringify(data)});
     return row?"Barang berhasil diubah.":"Barang diajukan untuk verifikasi.";
    });
   const form=dialog.querySelector("#dialogForm");
   form.addEventListener("input",()=>pricePreview(form,active));
   form.addEventListener("change",()=>pricePreview(form,active));
   pricePreview(form,active);
  }
  document.getElementById("addItem").onclick=()=>openItemForm(null);
  bind("[data-edit-item]",el=>openItemForm(rows.find(r=>r.item_id===Number(el.dataset.editItem))));
  bind("[data-delete-item]",async el=>{
   if(confirm("Hapus pengajuan barang Pending ini?")){await api(`/tenant/items/${el.dataset.deleteItem}`,{method:"DELETE"});toast("Barang Pending dihapus.");}
  });
  bind("[data-recall-item]",async el=>{
   if(confirm("Ajukan penarikan barang ini dari rak?")){await api(`/tenant/items/${el.dataset.recallItem}/return`,{method:"POST",body:"{}"});toast("Penarikan barang diproses.");}
  });
 },
 wallet:async()=>{
  title.textContent="Dompet & Pencairan";
  const [unpaid,payouts,tenant,profile]=await Promise.all([api("/tenant/sales/unpaid"),api("/tenant/payouts"),api("/tenant/dashboard"),api("/auth/me")]);
  content.innerHTML=renderSummary(tenant)+`<h2>Penjualan Belum Cair</h2>`+
   table(unpaid,[{key:"item_name",label:"Barang"},{key:"transaction_date",label:"Tanggal",render:r=>formatDate(r.transaction_date)},
    {key:"selling_price",label:"Harga Jual",render:r=>fmt.format(r.selling_price||0)},
    {key:"tenant_earning",label:"Pendapatan",render:r=>fmt.format(r.tenant_earning||0)},
    {key:"detail_id",label:"Aksi",render:r=>`<button class="btn" data-payout="${r.detail_id}">Ajukan Payout</button>`}],
    "Belum ada penjualan yang dapat diajukan untuk payout.")+
   `<h2>Riwayat Payout</h2>`+table(payouts,[{key:"amount",label:"Jumlah",render:r=>fmt.format(r.amount||0)},
    {key:"status",label:"Status",render:r=>status(r.status)},{key:"payout_date",label:"Tanggal",render:r=>formatDate(r.payout_date)}]);
  bind("[data-payout]",async el=>{
   const row=unpaid.find(sale=>sale.detail_id===Number(el.dataset.payout));
   if(!row||!await confirmPayout(row,profile))return;
   await api("/tenant/payouts",{method:"POST",body:JSON.stringify({detail_id:Number(el.dataset.payout)})});
   toast("Pengajuan payout terkirim.");
  });
 },
 report:async()=>{
  title.textContent="Laporan Penjualan";
  async function renderReport(filters){
   const params=new URLSearchParams();
   Object.entries(filters).forEach(([key,value])=>{if(value)params.set(key,value);});
   const query=params.toString();
   const [rows,dashboard]=await Promise.all([
    api(`/tenant/report${query?`?${query}`:""}`),api("/tenant/dashboard")
   ]);
   content.innerHTML=renderSummary(dashboard)+`<form id="tenantSalesFilters" class="card form-inline report-filters">
    <label>Tanggal Mulai<input type="date" name="from" value="${escapeHtml(filters.from)}"></label>
    <label>Tanggal Akhir<input type="date" name="to" value="${escapeHtml(filters.to)}"></label>
    <label>Cari nama barang<input type="search" name="search" maxlength="100" placeholder="Nama barang terjual" value="${escapeHtml(filters.search)}"></label>
    <div class="report-filter-actions"><button class="btn-primary">Filter / Terapkan</button><button type="button" class="btn" id="resetTenantSalesFilters">Reset</button></div>
   </form>`+table(rows,[{key:"transaction_date",label:"Tanggal",render:r=>formatDate(r.transaction_date)},
    {key:"transaction_id",label:"No. Transaksi",render:r=>`#${escapeHtml(r.transaction_id)}`},{key:"item_name",label:"Barang"},
    {key:"rack_code",label:"Kode Rak"},{key:"base_price",label:"Harga Dasar",render:r=>fmt.format(r.base_price||0)},
    {key:"selling_price",label:"Harga Jual",render:r=>fmt.format(r.selling_price||0)},
    {key:"store_commission",label:"Komisi",render:r=>fmt.format(r.store_commission||0)},
    {key:"tenant_earning",label:"Pendapatan",render:r=>fmt.format(r.tenant_earning||0)}],
    "Tidak ada penjualan yang cocok dengan filter.");
   const form=document.getElementById("tenantSalesFilters");
   form.onsubmit=async event=>{
    event.preventDefault();
    try{await renderReport(Object.fromEntries(new FormData(form)));}catch(error){toast(error.message,"error");}
   };
   document.getElementById("resetTenantSalesFilters").onclick=async()=>{
    try{await renderReport({from:"",to:"",search:""});}catch(error){toast(error.message,"error");}
   };
  }
  try{await renderReport({from:"",to:"",search:""});}catch(error){toast(error.message,"error");}
 },
 profile:async()=>{
  title.textContent="Update Profil";
  const [user,dashboard]=await Promise.all([api("/auth/me"),api("/tenant/dashboard")]);
  content.innerHTML=renderSummary(dashboard)+`<form id="tenantProfile" class="card form-inline">
   <label>Nama<input name="name" value="${escapeHtml(user.name)}"></label><label>Password Baru<input type="password" name="password"></label>
   <label>Nama Toko<input name="store_name" value="${escapeHtml(user.store_name||"")}"></label>
   <label>Nama Bank<input name="bank_name" value="${escapeHtml(user.bank_name||"")}"></label>
   <label>Nomor Rekening<input name="bank_account" value="${escapeHtml(user.bank_account||"")}"></label><button class="btn-primary">Simpan</button></form>`;
  document.getElementById("tenantProfile").onsubmit=async e=>{
   e.preventDefault();
   try{
    await api("/profile",{method:"PUT",body:JSON.stringify(Object.fromEntries(new FormData(e.currentTarget)))});
    const updated=await api("/auth/me");
    localStorage.setItem("rackpop_user",JSON.stringify(updated));
    document.getElementById("userBadge").textContent=`${updated.name} • ${updated.role}`;
    toast("Profil diperbarui.");
    await load("profile");
   }catch(error){toast(error.message,"error");}
  };
 }
};
async function load(page){
 currentPage=page;
 nav.querySelectorAll("[data-page]").forEach(button=>{
  const isActive=button.dataset.page===page;
  button.classList.toggle("active",isActive);
  if(isActive)button.setAttribute("aria-current","page");
  else button.removeAttribute("aria-current");
 });
 try{await pages[page]();}catch(error){toast(error.message,"error");}
}
export function start(){
 nav.innerHTML=["dashboard","rentals","items","wallet","report","profile"].map(p=>`<button class="nav-item" data-page="${p}">${({dashboard:"Dashboard",rentals:"Sewa Rak",items:"Barang Titipan",wallet:"Dompet",report:"Laporan",profile:"Profil"})[p]}</button>`).join("");
 nav.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>load(b.dataset.page));
 nav.querySelector("[data-page]").click();
}
