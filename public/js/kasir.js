import {api,toast} from "./api.js";

const nav=document.getElementById("mainNav"),content=document.getElementById("content"),title=document.getElementById("pageTitle");
const fmt=new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR"});
const escapeHtml=(v="")=>String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
const formatDate=value=>{
 if(!value)return "-";
 const date=new Date(value);
 return Number.isNaN(date.getTime())?"-":date.toLocaleDateString("id-ID",{day:"2-digit",month:"short",year:"numeric",timeZone:"UTC"});
};
const dialog=document.createElement("dialog");
dialog.className="receipt-dialog";
document.body.appendChild(dialog);
let cart=[];
let currentPage="dashboard";

function status(v){return `<span class="status ${escapeHtml(v)}">${escapeHtml(v)}</span>`}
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
async function showReceipt(transactionId){
 const result=await api(`/cashier/transactions/${transactionId}/receipt`);
 const transaction=result.transaction;
 const lines=result.details||[];
 if(!transaction)throw new Error("Struk transaksi tidak ditemukan.");
 dialog.innerHTML=`<form method="dialog" class="dialog-close"><button class="btn">Tutup</button></form>
  <section class="receipt" id="receipt">
   <h2>RackPop — Struk Pembelian</h2><p>No. transaksi: #${escapeHtml(transaction.transaction_id)}</p>
   <p>Tanggal: ${escapeHtml(new Date(transaction.transaction_date).toLocaleString("id-ID"))}</p>
   <p>Kasir: ${escapeHtml(transaction.cashier_name||"-")}</p><p>Pembayaran: ${escapeHtml(transaction.payment_method)}</p>
   ${table(lines,[{key:"item_name",label:"Barang"},{key:"member_name",label:"Member"},
    {key:"selling_price",label:"Harga",render:r=>fmt.format(r.selling_price||0)}],"Tidak ada rincian barang.")}
   <h3 class="receipt-total">Total: ${fmt.format(transaction.total_amount||0)}</h3>
   <button type="button" class="btn-primary no-print" id="printReceipt">Cetak Struk</button>
  </section>`;
 dialog.showModal();
 dialog.querySelector(".dialog-close").addEventListener("submit",e=>{e.preventDefault();dialog.close();});
 dialog.querySelector("#printReceipt").onclick=()=>window.print();
}
const pages={
 dashboard:async()=>{
  title.textContent="Dashboard Kasir";
  content.innerHTML=cards(await api("/cashier/dashboard"));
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
