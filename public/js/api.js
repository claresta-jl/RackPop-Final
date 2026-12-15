const API_BASE="/api";

export async function api(path,options={}) {
  const token=localStorage.getItem("rackpop_token");
  const response=await fetch(API_BASE+path,{
    ...options,
    headers:{
      "Content-Type":"application/json",
      ...(token?{Authorization:`Bearer ${token}`}:{}),
      ...(options.headers||{})
    }
  });
  const body=await response.json().catch(()=>({message:"Respons server tidak valid."}));
  if(!response.ok) throw new Error(body.message||"Permintaan gagal.");
  return body.data;
}

export function toast(message,type="success") {
  const el=document.createElement("div");
  el.className=`toast ${type==="error"?"error":""}`;
  el.textContent=message;
  document.getElementById("toastContainer").appendChild(el);
  setTimeout(()=>el.remove(),3500);
}
