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
const dialog=document.createElement("dialog");
dialog.className="edit-dialog";
document.body.appendChild(dialog);
let currentPage="dashboard";

function cards(items){return `<div class="grid cards">${items.map(x=>`<div class="card"><h3>${x.label}</h3><div class="metric">${x.value}</div></div>`).join("")}</div>`}
function table(rows,columns,empty="Tidak ada data."){
 if(!rows?.length)return `<div class="card empty-state">${escapeHtml(empty)}</div>`;
 return `<div class="table-wrap"><table><thead><tr>${columns.map(c=>`<th>${c.label}</th>`).join("")}</tr></thead><tbody>${rows.map(row=>`<tr>${columns.map(c=>`<td>${c.render?c.render(row):escapeHtml(row[c.key]??"")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
function status(v){return statusBadge(v)}
async function summary(){
 const d=await api("/admin/dashboard");
 return cards([
  {label:"Rak Terisi",value:d.occupied_racks??0},{label:"Rak Kosong",value:(d.total_racks??0)-(d.occupied_racks??0)},
  {label:"Barang Pending",value:d.pending_items??0},{label:"Payout Pending",value:d.pending_payouts??0},
  {label:"Komisi Toko",value:fmt.format(d.commission_income||0)}
 ]);
}
function showDialog(heading,body,onSubmit){
 dialog.innerHTML=`<form method="dialog" class="dialog-close"><button class="btn" aria-label="Tutup">Tutup</button></form>
  <h2>${escapeHtml(heading)}</h2><form id="dialogForm" class="form-grid">${body}<div class="form-actions"><button type="button" class="btn" data-cancel>Batal</button><button type="submit" class="btn-primary">Simpan</button></div></form>`;
 dialog.showModal();
 dialog.querySelector(".dialog-close").addEventListener("submit",e=>{e.preventDefault();dialog.close();});
 dialog.querySelector("[data-cancel]").onclick=()=>dialog.close();
 dialog.querySelector("#dialogForm").onsubmit=async e=>{
  e.preventDefault();
  try{await onSubmit(Object.fromEntries(new FormData(e.currentTarget)));dialog.close();toast("Perubahan berhasil disimpan.");await load(currentPage);}
  catch(error){toast(error.message,"error");}
 };
}
function confirmPayout(row){
 return new Promise(resolve=>{
  if(dialog.open)dialog.close();
  dialog.returnValue="";
  dialog.innerHTML=`<button type="button" class="dialog-dismiss" aria-label="Tutup" data-cancel>×</button>
   <h2>Konfirmasi penyelesaian payout</h2>
   <div class="confirmation-details">
    <p><strong>Toko:</strong> ${escapeHtml(row.store_name||row.tenant_name||"-")}</p>
    <p><strong>Nominal transfer:</strong> ${fmt.format(row.amount??row.tenant_earning??0)}</p>
    <p><strong>Bank tujuan:</strong> ${escapeHtml(row.bank_name||"Belum diatur")}</p>
    <p><strong>Nomor rekening:</strong> ${escapeHtml(row.bank_account||"Belum diatur")}</p>
   </div>
   <div class="dialog-actions"><button type="button" class="btn" data-cancel>Batal</button>
    <button type="button" class="btn-primary" data-confirm>Ya, Selesaikan Transfer</button></div>`;
  const finish=confirmed=>dialog.close(confirmed?"confirm":"cancel");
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
function categoryOptions(selected=""){
 return categories.map(c=>`<option value="${c}" ${c===selected?"selected":""}>${c}</option>`).join("");
}
function renderDashboard(d,pendingItems,pendingPayouts){
 content.innerHTML=welcomeHeader("Admin",[
  {label:"Verifikasi Barang",page:"items"},
  {label:"Proses Payout",page:"payouts"}
 ])+cards([
  {label:"Rak Terisi",value:d.occupied_racks??0},{label:"Rak Kosong",value:(d.total_racks??0)-(d.occupied_racks??0)},
  {label:"Barang Pending",value:d.pending_items??0},{label:"Payout Pending",value:d.pending_payouts??0},
  {label:"Komisi Toko",value:fmt.format(d.commission_income||0)}
 ])+`<div class="dashboard-grid">
  <section class="dashboard-panel card"><div class="dashboard-panel-heading"><div><p class="panel-kicker">Perlu ditinjau</p><h2>Antrean Verifikasi Barang</h2></div><span class="panel-count">${pendingItems.length}</span></div>`+
  table(pendingItems.slice(0,5),[{key:"item_name",label:"Barang"},{key:"rack_code",label:"Rak"},
   {key:"category",label:"Kategori"},{key:"status",label:"Status",render:r=>status(r.status)}],
   "Tidak ada barang yang menunggu verifikasi.")+`</section>
  <section class="dashboard-panel card"><div class="dashboard-panel-heading"><div><p class="panel-kicker">Perlu diproses</p><h2>Antrean Payout Tenant</h2></div><span class="panel-count">${pendingPayouts.length}</span></div>`+
  table(pendingPayouts.slice(0,5),[{key:"store_name",label:"Toko"},{key:"item_name",label:"Barang"},
   {key:"amount",label:"Nominal",render:r=>fmt.format(r.amount??r.tenant_earning??0)},
   {key:"status",label:"Status",render:r=>status(r.status)}],
   "Tidak ada payout yang menunggu.")+`</section>
 </div><section class="dashboard-panel card"><div class="dashboard-panel-heading"><div><p class="panel-kicker">Kontrak</p><h2>Peringatan Sewa Hampir Habis</h2></div></div>`+
 table(d.expiring||[],[
  {key:"rack_code",label:"Kode Rak"},{key:"tenant_name",label:"Tenant"},{key:"end_date",label:"Berakhir",render:r=>formatDate(r.end_date)},
  {key:"remaining_days",label:"Sisa Hari",render:r=>`${escapeHtml(r.remaining_days)} hari`}
 ])+`</section>`;
 content.querySelectorAll("[data-dashboard-page]").forEach(button=>{
  button.onclick=()=>load(button.dataset.dashboardPage);
 });
}
const pages={
 dashboard:async()=>{
  title.textContent="Dashboard Admin";
  const [data,pendingItems,pendingPayouts]=await Promise.all([
   api("/admin/dashboard"),api("/admin/items?status=Pending"),api("/admin/payouts?status=Pending")
  ]);
  renderDashboard(data,pendingItems,pendingPayouts);
 },
 users:async()=>{
  title.textContent="Kelola Pengguna";
  const [rows,stats]=await Promise.all([api("/admin/users"),summary()]);
  content.innerHTML=stats+`<div class="section-heading"><h2>Pengguna</h2><button class="btn-primary" id="addUser">Tambah Admin/Kasir</button></div>`+table(rows,[
   {key:"name",label:"Nama"},{key:"email",label:"Email"},{key:"role",label:"Peran",render:r=>status(r.role)},
   {key:"store_name",label:"Toko"},{key:"total_balance",label:"Saldo",render:r=>fmt.format(r.total_balance||0)},
   {key:"user_id",label:"Aksi",render:r=>`<div class="actions"><button class="btn" data-edit="${r.user_id}">Ubah</button><button class="btn" data-reset="${r.user_id}">Reset password</button><button class="btn btn-danger" data-delete="${r.user_id}">Hapus</button></div>`}
  ]);
  content.querySelector("#addUser").onclick=()=>showDialog("Tambah akun staf",`
   <label>Nama<input name="name" required></label><label>Email<input name="email" type="email" required></label>
   <label>Peran<select name="role" required><option>Admin</option><option>Kasir</option></select></label>
   <label>Password awal<input name="password" type="password" minlength="6" required></label>`,
   data=>api("/admin/users",{method:"POST",body:JSON.stringify(data)}));
  bind("[data-edit]",el=>{
   const row=rows.find(x=>x.user_id===Number(el.dataset.edit));
   const roleField=row.role==="Tenant"?`<label>Peran<input value="Tenant" disabled></label>`:`<label>Peran<select name="role"><option ${row.role==="Admin"?"selected":""}>Admin</option><option ${row.role==="Kasir"?"selected":""}>Kasir</option></select></label>`;
   showDialog("Ubah data pengguna",`
    <label>Nama<input name="name" value="${escapeHtml(row.name)}" required></label>${roleField}
    ${row.role==="Tenant"?`<label>Nama toko<input name="store_name" value="${escapeHtml(row.store_name||"")}"></label>
    <label>Nama bank<input name="bank_name" value="${escapeHtml(row.bank_name||"")}"></label>
    <label>Nomor rekening<input name="bank_account" value="${escapeHtml(row.bank_account||"")}"></label>`:""}`,
    data=>api(`/admin/users/${row.user_id}`,{method:"PUT",body:JSON.stringify(data)}));
  });
  bind("[data-reset]",el=>{
   const row=rows.find(x=>x.user_id===Number(el.dataset.reset));
   showDialog(`Reset password — ${row.name}`,`<label>Password baru<input name="password" type="password" minlength="6" required></label>`,
    data=>api(`/admin/users/${row.user_id}/password`,{method:"PUT",body:JSON.stringify(data)}));
  });
  bind("[data-delete]",async el=>{
   if(!confirm("Hapus akun ini? Penghapusan dapat ditolak jika masih memiliki data terkait."))return;
   await api(`/admin/users/${el.dataset.delete}`,{method:"DELETE"});
   toast("Pengguna berhasil dihapus.");
  });
 },
 racks:async()=>{
  title.textContent="Kelola Rak & Grup";
  const [racks,groups,available,stats]=await Promise.all([api("/admin/racks"),api("/admin/groups"),api("/admin/rentals/available-racks"),summary()]);
  content.innerHTML=stats+`<div class="section-heading"><h2>Data Rak</h2><button class="btn-primary" id="addRack">Tambah Rak</button></div>`+
   table(racks,[{key:"rack_code",label:"Kode"},{key:"zone_location",label:"Zona"},{key:"allowed_category",label:"Kategori"},
    {key:"monthly_fee",label:"Biaya/Bulan",render:r=>fmt.format(r.monthly_fee||0)},
    {key:"rack_id",label:"Aksi",render:r=>`<div class="actions"><button class="btn" data-rack-edit="${r.rack_id}">Ubah</button><button class="btn btn-danger" data-rack-delete="${r.rack_id}">Hapus</button></div>`}])+
   `<h3>Rak Kosong</h3>`+table(available,[{key:"rack_code",label:"Kode"},{key:"zone_location",label:"Zona"},{key:"allowed_category",label:"Kategori"}])+
   `<div class="section-heading"><h2>Master Grup</h2><button class="btn-primary" id="addGroup">Tambah Grup</button></div>`+
   table(groups,[{key:"group_name",label:"Nama Grup"},{key:"group_id",label:"Aksi",render:r=>`<div class="actions"><button class="btn" data-group-edit="${r.group_id}">Ubah</button><button class="btn btn-danger" data-group-delete="${r.group_id}">Hapus</button></div>`}]);
  content.querySelector("#addRack").onclick=()=>showDialog("Tambah rak",`
   <label>Kode rak<input name="rack_code" required></label><label>Zona lokasi<input name="zone_location" required></label>
   <label>Kategori yang diizinkan<select name="allowed_category">${categoryOptions()}</select></label>
   <label>Biaya bulanan<input name="monthly_fee" type="number" min="0" step=".01" required></label>`,
   data=>api("/admin/racks",{method:"POST",body:JSON.stringify(data)}));
  content.querySelector("#addGroup").onclick=()=>showDialog("Tambah grup K-Pop",`<label>Nama grup<input name="group_name" required></label>`,
   data=>api("/admin/groups",{method:"POST",body:JSON.stringify(data)}));
  bind("[data-rack-edit]",el=>{
   const row=racks.find(x=>x.rack_id===Number(el.dataset.rackEdit));
   showDialog("Ubah rak",`<label>Kode rak<input name="rack_code" value="${escapeHtml(row.rack_code)}" required></label>
    <label>Zona lokasi<input name="zone_location" value="${escapeHtml(row.zone_location)}" required></label>
    <label>Kategori<select name="allowed_category">${categoryOptions(row.allowed_category)}</select></label>
    <label>Biaya bulanan<input name="monthly_fee" type="number" min="0" step=".01" value="${row.monthly_fee}" required></label>`,
    data=>api(`/admin/racks/${row.rack_id}`,{method:"PUT",body:JSON.stringify(data)}));
  });
  bind("[data-rack-delete]",async el=>{if(confirm("Hapus rak ini? Rak dengan riwayat sewa tidak dapat dihapus."))await api(`/admin/racks/${el.dataset.rackDelete}`,{method:"DELETE"});});
  bind("[data-group-edit]",el=>{
   const row=groups.find(x=>x.group_id===Number(el.dataset.groupEdit));
   showDialog("Ubah nama grup",`<label>Nama grup<input name="group_name" value="${escapeHtml(row.group_name)}" required></label>`,
    data=>api(`/admin/groups/${row.group_id}`,{method:"PUT",body:JSON.stringify(data)}));
  });
  bind("[data-group-delete]",async el=>{if(confirm("Hapus grup ini? Grup yang dipakai barang tidak dapat dihapus."))await api(`/admin/groups/${el.dataset.groupDelete}`,{method:"DELETE"});});
 },
 rentals:async()=>{
  title.textContent="Persetujuan Sewa Rak";
  const [rows,stats]=await Promise.all([api("/admin/rentals"),summary()]);
  content.innerHTML=stats+table(rows,[{key:"rack_code",label:"Rak"},{key:"store_name",label:"Toko"},
   {key:"allowed_category",label:"Kategori"},{key:"start_date",label:"Mulai",render:r=>formatDate(r.start_date)},
   {key:"end_date",label:"Berakhir",render:r=>formatDate(r.end_date)},
   {key:"rental_fee",label:"Biaya",render:r=>fmt.format(r.rental_fee||0)},
   {key:"status",label:"Status",render:r=>status(r.status)},
   {key:"rental_id",label:"Aksi",render:r=>r.status==="Pending"?`<div class="actions"><button class="btn btn-success" data-rental-approve="${r.rental_id}">Setujui</button><button class="btn btn-danger" data-rental-reject="${r.rental_id}">Tolak</button></div>`:
    r.status==="Active"?`<button class="btn btn-cancel-rental" data-rental-cancel="${r.rental_id}">Batalkan Sewa</button>`:"-" }]);
  bind("[data-rental-approve]",el=>api(`/admin/rentals/${el.dataset.rentalApprove}/status`,{method:"PUT",body:JSON.stringify({status:"Active"})}).then(()=>toast("Sewa disetujui.")));
  bind("[data-rental-reject]",el=>api(`/admin/rentals/${el.dataset.rentalReject}/status`,{method:"PUT",body:JSON.stringify({status:"Cancelled"})}).then(()=>toast("Pengajuan sewa ditolak.")));
  bind("[data-rental-cancel]",async el=>{
   if(!confirm("Yakin ingin membatalkan sewa rak ini sebelum masa berakhir? Biaya sewa tidak dapat dikembalikan dan seluruh sisa barang aktif di rak ini akan otomatis ditarik (status Returned)."))return;
   await api(`/admin/rentals/${el.dataset.rentalCancel}/cancel`,{method:"PUT"});
   toast("Sewa rak dibatalkan dan sisa barang ditandai Returned.");
  });
 },
 items:async()=>{
  title.textContent="Verifikasi & Pengembalian Barang";
  const [pending,available,stats]=await Promise.all([api("/admin/items?status=Pending"),api("/admin/items?status=Available"),summary()]);
  content.innerHTML=stats+`<h2>Barang menunggu verifikasi</h2>`+table(pending,[{key:"item_name",label:"Barang"},{key:"member_name",label:"Member"},
   {key:"group_name",label:"Grup"},{key:"category",label:"Kategori"},{key:"rack_code",label:"Rak"},
   {key:"status",label:"Status",render:r=>status(r.status)},{key:"item_id",label:"Aksi",render:r=>`<div class="actions"><button class="btn btn-success" data-approve="${r.item_id}">Lolos</button><button class="btn btn-danger" data-reject="${r.item_id}">Tolak</button></div>`}])+
   `<h2>Barang tersedia — proses pengembalian</h2>`+table(available,[{key:"item_name",label:"Barang"},{key:"group_name",label:"Grup"},
   {key:"rack_code",label:"Rak"},{key:"status",label:"Status",render:r=>status(r.status)},
   {key:"item_id",label:"Aksi",render:r=>`<div class="actions"><button class="btn btn-danger" data-return="${r.item_id}" data-reason="Lease Expired">Sewa berakhir</button><button class="btn" data-return="${r.item_id}" data-reason="Tenant Recall">Penarikan tenant</button></div>`}]);
  bind("[data-approve]",el=>api(`/admin/items/${el.dataset.approve}/approve`,{method:"POST",body:"{}"}).then(()=>toast("Barang lolos verifikasi.")));
  bind("[data-reject]",el=>api(`/admin/items/${el.dataset.reject}/return`,{method:"POST",body:JSON.stringify({return_reason:"Rejected"})}).then(()=>toast("Barang ditolak.")));
  bind("[data-return]",el=>api(`/admin/items/${el.dataset.return}/return`,{method:"POST",body:JSON.stringify({return_reason:el.dataset.reason})}).then(()=>toast("Pengembalian barang diproses.")));
 },
 payouts:async()=>{
  title.textContent="Persetujuan Payout";
  const [rows,stats]=await Promise.all([api("/admin/payouts?status=Pending"),summary()]);
  content.innerHTML=stats+table(rows,[{key:"store_name",label:"Toko"},{key:"tenant_name",label:"Tenant"},
   {key:"item_name",label:"Barang"},{key:"amount",label:"Jumlah",render:r=>fmt.format(r.amount||r.tenant_earning||0)},
   {key:"status",label:"Status",render:r=>status(r.status)},
   {key:"payout_id",label:"Aksi",render:r=>`<button class="btn btn-success" data-complete="${r.payout_id}">Selesaikan transfer</button>`}],"Tidak ada pengajuan payout yang menunggu.");
  bind("[data-complete]",async el=>{
   const row=rows.find(payout=>payout.payout_id===Number(el.dataset.complete));
   if(!row||!await confirmPayout(row))return;
   await api(`/admin/payouts/${el.dataset.complete}/complete`,{method:"POST",body:"{}"});
   toast("Transfer payout diselesaikan.");
  });
 },
 report:async()=>{
  title.textContent="Laporan Toko";
  async function renderReport(filters){
   const params=new URLSearchParams();
   Object.entries(filters).forEach(([key,value])=>{if(value)params.set(key,value);});
   const query=params.toString();
   const d=await api(`/admin/report${query?`?${query}`:""}`);
   const sales=d.sales||[];
   const gross=sales.reduce((sum,row)=>sum+Number(row.gross_amount||0),0);
   const commission=sales.reduce((sum,row)=>sum+Number(row.commission_income||0),0);
   const tenantEarning=sales.reduce((sum,row)=>sum+Number(row.tenant_earning||0),0);
   content.innerHTML=cards([
    {label:"Total Omzet Kotor",value:fmt.format(gross)},
    {label:"Total Komisi Toko",value:fmt.format(commission)},
    {label:"Total Pendapatan Tenant",value:fmt.format(tenantEarning)}
   ])+`<form id="adminSalesFilters" class="card form-inline report-filters">
    <label>Tanggal Mulai<input type="date" name="from" value="${escapeHtml(filters.from)}"></label>
    <label>Tanggal Akhir<input type="date" name="to" value="${escapeHtml(filters.to)}"></label>
    <label>Tenant<select name="tenant_id"><option value="">Semua Tenant</option>
     ${(d.tenants||[]).map(tenant=>`<option value="${tenant.tenant_id}" ${String(filters.tenant_id)===String(tenant.tenant_id)?"selected":""}>${escapeHtml(tenant.store_name||tenant.name)}</option>`).join("")}
    </select></label>
    <label>Pencarian<input type="search" name="search" maxlength="100" placeholder="Nama barang, kode rak, atau nomor transaksi" value="${escapeHtml(filters.search)}"></label>
    <div class="report-filter-actions"><button class="btn-primary">Filter / Terapkan</button><button type="button" class="btn" id="resetAdminSalesFilters">Reset</button></div>
   </form><h2>Penjualan</h2>`+table(sales,[{key:"transaction_id",label:"No. Transaksi",render:r=>`#${escapeHtml(r.transaction_id)}`},
    {key:"transaction_date",label:"Tanggal",render:r=>formatDate(r.transaction_date)},
    {key:"store_name",label:"Tenant"},{key:"rack_code",label:"Kode Rak"},{key:"item_name",label:"Barang"},
    {key:"gross_amount",label:"Omzet Kotor",render:r=>fmt.format(r.gross_amount||0)},
    {key:"commission_income",label:"Komisi Toko",render:r=>fmt.format(r.commission_income||0)},
    {key:"tenant_earning",label:"Pendapatan Tenant",render:r=>fmt.format(r.tenant_earning||0)}],
    "Tidak ada transaksi yang cocok dengan filter.")+`<h3>Slow Moving</h3>`+
   table(d.slow_moving||[],[{key:"item_name",label:"Barang"},{key:"rack_code",label:"Rak"},
    {key:"base_price",label:"Harga",render:r=>fmt.format(r.base_price||0)},{key:"days_available",label:"Hari",render:r=>`${escapeHtml(r.days_available)} hari`}]);
   const form=document.getElementById("adminSalesFilters");
   form.onsubmit=async event=>{
    event.preventDefault();
    const values=Object.fromEntries(new FormData(form));
    try{await renderReport(values);}catch(error){toast(error.message,"error");}
   };
   document.getElementById("resetAdminSalesFilters").onclick=async()=>{
    try{await renderReport({from:"",to:"",tenant_id:"",search:""});}catch(error){toast(error.message,"error");}
   };
  }
  try{await renderReport({from:"",to:"",tenant_id:"",search:""});}catch(error){toast(error.message,"error");}
 },
 profile:async()=>{
  title.textContent="Profil";
  const [user,stats]=await Promise.all([api("/auth/me"),summary()]);
  content.innerHTML=stats+`<form id="profileForm" class="card form-inline"><label>Nama<input name="name" value="${escapeHtml(user.name)}"></label><label>Password Baru<input type="password" name="password"></label><button class="btn-primary">Simpan</button></form>`;
  document.getElementById("profileForm").onsubmit=async e=>{
   e.preventDefault();
   try{
    await api("/profile",{method:"PUT",body:JSON.stringify(Object.fromEntries(new FormData(e.currentTarget)))});
    const updated=await api("/auth/me");
    localStorage.setItem("rackpop_user",JSON.stringify(updated));
    document.getElementById("userBadge").textContent=`${updated.name} • ${updated.role}`;
    toast("Profil diperbarui.");
    await load("profile");
   }
   catch(err){toast(err.message,"error");}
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
 nav.innerHTML=["dashboard","users","racks","rentals","items","payouts","report","profile"].map(p=>`<button class="nav-item" data-page="${p}">${({dashboard:"Dashboard",users:"Pengguna",racks:"Rak & Grup",rentals:"Sewa Rak",items:"Barang",payouts:"Pencairan",report:"Laporan",profile:"Profil"})[p]}</button>`).join("");
 nav.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>load(b.dataset.page));
 nav.querySelector("[data-page]").click();
}
