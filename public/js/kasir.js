import {api,toast} from "./api.js";
import {statusBadge,welcomeHeader} from "./ui.js";

const nav=document.getElementById("mainNav"),content=document.getElementById("content"),title=document.getElementById("pageTitle");
const fmt=new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR"});
const escapeHtml=(v="")=>String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
const formatDate=value=>{
 if(!value)return "-";
 const date=new Date(value);
 return Number.isNaN(date.getTime())?"-":date.toLocaleDateString("id-ID",{day:"2-digit",month:"short",year:"numeric",timeZone:"UTC"});
};
const formatTime=value=>{
 const date=new Date(value);
 return Number.isNaN(date.getTime())?"-":date.toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit"});
};
const dialog=document.createElement("dialog");
dialog.className="receipt-dialog";
document.body.appendChild(dialog);
let cart=[];
let currentPage="dashboard";

function status(v){return statusBadge(v)}
function cards(d){return `<div class="grid cards">
 <div class="card"><h3>Transaksi Hari Ini</h3><div class="metric">${d.total_transactions||0}</div></div>
 <div class="card"><h3>Pemasukan Hari Ini</h3><div class="metric">${fmt.format(d.today_income||0)}</div></div>
 <div class="card"><h3>Cash</h3><div class="metric">${fmt.format(d.cash_income||0)}</div></div>
 <div class="card"><h3>QRIS</h3><div class="metric">${fmt.format(d.qris_income||0)}</div></div>
 <div class="card"><h3>Transfer / Debit</h3><div class="metric">${fmt.format(Number(d.transfer_income||0)+Number(d.debit_income||0))}</div></div>
 </div>`}
function table(rows,cols,empty="Tidak ada data."){
 if(!rows?.length)return `<div class="card empty-state">${escapeHtml(empty)}</div>`;
 return `<div class="table-wrap"><table><thead><tr>${cols.map(c=>`<th>${c.label}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr>${cols.map(c=>`<td>${c.render?c.render(r):escapeHtml(r[c.key]??"")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
async function showReceipt(transactionId,printDirect=false){
 const printWindow=printDirect?window.open("","_blank","width=380,height=650"):null;
 if(printDirect&&!printWindow){toast("Jendela cetak diblokir. Izinkan pop-up untuk mencetak struk.","error");return;}
 try{
  const result=await api(`/cashier/transactions/${transactionId}/receipt`);
  const transaction=result.transaction;
  const lines=result.details||[];
  if(!transaction)throw new Error("Struk transaksi tidak ditemukan.");
  if(printWindow){writePrintWindow(printWindow,transaction,lines);return;}
  dialog.innerHTML=`<form method="dialog" class="dialog-close"><button class="btn">Tutup</button></form>
   <div class="receipt-preview">${receiptMarkup(transaction,lines)}</div>
   <button type="button" class="btn-primary receipt-button" id="printReceipt">Cetak Struk</button>`;
  dialog.showModal();
  dialog.querySelector(".dialog-close").addEventListener("submit",e=>{e.preventDefault();dialog.close();});
  dialog.querySelector("#printReceipt").onclick=()=>printReceipt(transaction,lines);
 }catch(error){
  if(printWindow&&!printWindow.closed)printWindow.close();
  throw error;
 }
}
function receiptMarkup(transaction,lines){
 const total=Number(transaction.total_amount)||0;
 const date=new Date(transaction.transaction_date);
 const transactionDate=Number.isNaN(date.getTime())?"-":date.toLocaleString("id-ID");
 const items=lines.map(item=>{
  const price=Number(item.selling_price)||0;
  const rackAndTenant=[item.rack_code,item.store_name].filter(Boolean).map(escapeHtml).join(" / ");
  return `<div class="receipt-item">
   <div class="receipt-item-name">${escapeHtml(item.item_name||"Barang")}</div>
   <div class="receipt-item-meta"><span>${rackAndTenant||"-"}</span><span>1 x ${fmt.format(price)}</span></div>
   <div class="receipt-item-price"><span>Subtotal</span><strong>${fmt.format(price)}</strong></div>
  </div>`;
 }).join("");
 const cashSummary=transaction.payment_method==="Cash"
  ?`<p>Tunai diterima: ${fmt.format(total)}</p><p>Kembalian: ${fmt.format(0)}</p>`:"";
 return `<section class="receipt">
  <header class="receipt-header">
   <img src="/images/logo.png" alt="Logo RackPop" style="width: 75px; height: auto; margin-bottom: 4px;">
   <h2>RACKPOP RETAIL &amp; CONSIGNMENT</h2>
   <p>Jl. Surya Sumantri No. 65, Sukawarna, Kec. Sukajadi</p>
   <p>Kota Bandung, Jawa Barat 40164</p>
  </header>
  <hr class="receipt-divider">
  <div class="receipt-meta">
   <p>No. Struk: #${escapeHtml(transaction.transaction_id)}</p>
   <p>Tanggal/Waktu: ${escapeHtml(transactionDate)}</p>
   <p>Kasir: ${escapeHtml(transaction.cashier_name||"-")}</p>
   <p>Metode Pembayaran: ${escapeHtml(transaction.payment_method||"-")}</p>
  </div>
  <hr class="receipt-divider">
  <div class="receipt-items">${items||"<p>Tidak ada rincian barang.</p>"}</div>
  <hr class="receipt-divider">
  <div class="receipt-summary">
   <p class="receipt-total"><strong>Total Belanja: ${fmt.format(total)}</strong></p>
   ${cashSummary}
  </div>
  <hr class="receipt-divider">
  <footer class="receipt-footer">Terima kasih telah berbelanja di RackPop! Barang yang sudah dibeli tidak dapat ditukar/dikembalikan.</footer>
 </section>`;
}
function printReceipt(transaction,lines){
 const printWindow=window.open("","_blank","width=380,height=650");
 if(!printWindow){toast("Jendela cetak diblokir. Izinkan pop-up untuk mencetak struk.","error");return;}
 writePrintWindow(printWindow,transaction,lines);
}
function writePrintWindow(printWindow,transaction,lines){
 printWindow.onload=()=>{
  printWindow.focus();
  printWindow.print();
  printWindow.close();
 };
 printWindow.document.open();
 printWindow.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Struk #${escapeHtml(transaction.transaction_id)}</title>
  <link rel="stylesheet" href="${window.location.origin}/css/style.css">
  </head><body>${receiptMarkup(transaction,lines)}</body></html>`);
 printWindow.document.close();
}
const pages={
 dashboard:async()=>{
  title.textContent="Dashboard Kasir";
  const [dashboard,overview]=await Promise.all([
   api("/cashier/dashboard"),api("/cashier/dashboard/overview")
  ]);
  const transactions=overview.recent_transactions||[];
  const limitedStock=overview.limited_stock||[];
  content.innerHTML=welcomeHeader("Kasir",[
   {label:"Buka Kasir POS",page:"pos"},
   {label:"Lihat Riwayat Struk",page:"transactions"}
  ])+cards(dashboard)+`<div class="dashboard-grid">
   <section class="dashboard-panel card"><div class="dashboard-panel-heading"><div><p class="panel-kicker">Hari ini</p><h2>Transaksi Terbaru</h2></div><span class="panel-count">${transactions.length}</span></div>
    ${table(transactions,[{key:"transaction_id",label:"ID Struk",render:r=>`#${escapeHtml(r.transaction_id)}`},
     {key:"transaction_date",label:"Waktu",render:r=>formatTime(r.transaction_date)},
     {key:"payment_method",label:"Metode",render:r=>status(r.payment_method)},
     {key:"total_amount",label:"Total",render:r=>fmt.format(r.total_amount||0)},
     {key:"transaction_id",label:"",render:r=>`<button class="btn btn-small" data-dashboard-receipt="${r.transaction_id}">Cetak Struk</button>`}],
     "Belum ada transaksi hari ini.")}
   </section>
   <section class="dashboard-panel card"><div class="dashboard-panel-heading"><div><p class="panel-kicker">Stok terbatas</p><h2>Last Stock (1–2 pcs)</h2></div><span class="panel-count">${limitedStock.length}</span></div>
    ${limitedStock.length?`<div class="limited-stock-list">${limitedStock.slice(0,8).map(item=>`<article class="limited-stock-item">
     <div><strong>${escapeHtml(item.item_name)}</strong><span>${escapeHtml(item.rack_code)} · ${escapeHtml(item.tenant_store||"Tenant")}</span></div>
     <span class="stock-count">${Number(item.remaining_stock)} pcs</span>
    </article>`).join("")}</div>`:`<div class="dashboard-empty compact"><p>Tidak ada barang dengan stok tersisa 1–2 pcs saat ini.</p></div>`}
   </section>
  </div>`;
  content.querySelectorAll("[data-dashboard-page]").forEach(button=>{
   button.onclick=()=>load(button.dataset.dashboardPage);
  });
  content.querySelectorAll("[data-dashboard-receipt]").forEach(button=>{
   button.onclick=async()=>{
    try{await showReceipt(button.dataset.dashboardReceipt,true);}
    catch(error){toast(error.message,"error");}
   };
  });
 },
 pos:async()=>{
  title.textContent="POS - Penjualan";
  const [items,dashboard]=await Promise.all([api("/cashier/catalog"),api("/cashier/dashboard")]);
  content.innerHTML=cards(dashboard)+`<div class="pos-layout"><section>
   <label class="sr-only" for="posSearch">Cari barang</label><input id="posSearch" class="search" placeholder="Cari kode rak, grup, member, atau barang">
   <div id="catalog" class="catalog"></div></section><aside class="card cart"><h3>Keranjang</h3><div id="cartItems"></div>
   <label>Metode Pembayaran<select id="paymentMethod"><option>Cash</option><option>QRIS</option><option>Transfer</option><option>Debit</option></select></label>
   <button id="checkoutBtn" class="btn-primary checkout-button">Checkout</button></aside></div>`;
  const catalog=document.getElementById("catalog"),search=document.getElementById("posSearch");
  function render(list){
   catalog.innerHTML=list.map(i=>`<article class="card item-card"><h3>${escapeHtml(i.item_name)}</h3>
    <div>${escapeHtml(i.member_name||"-")} • ${escapeHtml(i.group_name||"-")}</div>
    <strong>${fmt.format(i.selling_price||0)}</strong><div class="muted">${escapeHtml(i.rack_code||"")}</div>
    <button class="btn-primary add-cart" data-add="${i.item_id}">Tambah ke Keranjang</button></article>`).join("")||
    `<div class="card empty-state">${items.length?"Tidak ada barang yang cocok dengan pencarian.":"Belum ada barang berstatus Available. Pastikan Tenant sudah mendaftarkan barang dan Admin sudah memverifikasinya."}</div>`;
   catalog.querySelectorAll("[data-add]").forEach(button=>button.onclick=()=>{
    const item=list.find(x=>x.item_id===Number(button.dataset.add));
    if(item&&!cart.some(x=>x.item_id===item.item_id)){cart.push(item);toast("Barang ditambahkan ke keranjang.");}
    else toast("Barang sudah ada di keranjang.","error");
    renderCart();
   });
  }
  function renderCart(){
   const total=cart.reduce((n,i)=>n+Number(i.selling_price||0),0);
   document.getElementById("cartItems").innerHTML=cart.map((i,x)=>`<div class="cart-line"><span>${escapeHtml(i.item_name)}</span>
    <strong>${fmt.format(i.selling_price||0)}</strong><button class="btn" data-remove="${x}" aria-label="Hapus ${escapeHtml(i.item_name)}">Hapus</button></div>`).join("")+
    `<hr><strong>Total ${fmt.format(total)}</strong>`;
   document.querySelectorAll("[data-remove]").forEach(b=>b.onclick=()=>{cart.splice(Number(b.dataset.remove),1);renderCart();});
  }
  render(items);renderCart();
  search.oninput=()=>{
   const q=search.value.toLocaleLowerCase();
   render(items.filter(i=>[i.rack_code,i.group_name,i.member_name,i.item_name].some(v=>String(v||"").toLocaleLowerCase().includes(q))));
  };
  document.getElementById("checkoutBtn").onclick=async()=>{
   if(!cart.length)return toast("Keranjang masih kosong.","error");
   const checkoutButton=document.getElementById("checkoutBtn");
   checkoutButton.disabled=true;
   try{
    const result=await api("/cashier/checkout",{method:"POST",body:JSON.stringify({
     item_ids:cart.map(i=>i.item_id),payment_method:document.getElementById("paymentMethod").value
    })});
    const transactionId=result.transaction_id;
    cart=[];
    toast(`Transaksi #${transactionId} berhasil.`);
    await load("pos");
    await showReceipt(transactionId);
   }catch(error){toast(error.message,"error");checkoutButton.disabled=false;}
  };
 },
 transactions:async()=>{
  title.textContent="Riwayat Transaksi";
  const [rows,dashboard]=await Promise.all([api("/cashier/transactions"),api("/cashier/dashboard")]);
  content.innerHTML=cards(dashboard)+table(rows,[{key:"transaction_id",label:"No"},{key:"transaction_date",label:"Tanggal",render:r=>formatDate(r.transaction_date)},
   {key:"payment_method",label:"Metode",render:r=>status(r.payment_method)},
   {key:"total_amount",label:"Total",render:r=>fmt.format(r.total_amount||0)},
   {key:"item_count",label:"Jumlah Barang"},
   {key:"transaction_id",label:"Struk",render:r=>`<button class="btn" data-receipt="${r.transaction_id}">Lihat struk</button>`}]);
  content.querySelectorAll("[data-receipt]").forEach(button=>button.onclick=async()=>{try{await showReceipt(button.dataset.receipt);}catch(error){toast(error.message,"error");}});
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
 nav.innerHTML=["dashboard","pos","transactions"].map(p=>`<button class="nav-item" data-page="${p}">${p==="dashboard"?"Dashboard":p==="pos"?"POS Penjualan":"Riwayat"}</button>`).join("");
 nav.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>load(b.dataset.page));
 nav.querySelector("[data-page]").click();
}
