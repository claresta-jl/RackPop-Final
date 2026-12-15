import { api,toast } from "./api.js";

const authScreen=document.getElementById("authScreen");
const shell=document.getElementById("shell");
const loginForm=document.getElementById("loginForm");
const registerForm=document.getElementById("registerForm");
const sidebar=document.querySelector(".sidebar");
const menuToggle=document.getElementById("menuToggle");
const drawerBackdrop=document.getElementById("drawerBackdrop");

function setDrawerOpen(open){
  sidebar.classList.toggle("open",open);
  drawerBackdrop.classList.toggle("open",open);
  document.body.classList.toggle("drawer-open",open);
  menuToggle.setAttribute("aria-expanded",String(open));
}

menuToggle.addEventListener("click",()=>setDrawerOpen(!sidebar.classList.contains("open")));
drawerBackdrop.addEventListener("click",()=>setDrawerOpen(false));
document.getElementById("mainNav").addEventListener("click",event=>{
  if(event.target.closest(".nav-item"))setDrawerOpen(false);
});
document.addEventListener("keydown",event=>{
  if(event.key==="Escape")setDrawerOpen(false);
});
window.addEventListener("resize",()=>{
  if(window.innerWidth>768)setDrawerOpen(false);
});

document.getElementById("showRegister").addEventListener("click",()=>{
  loginForm.classList.add("hidden");document.getElementById("showRegister").classList.add("hidden");
  registerForm.classList.remove("hidden");document.getElementById("showLogin").classList.remove("hidden");
});
document.getElementById("showLogin").addEventListener("click",()=>{
  registerForm.classList.add("hidden");document.getElementById("showLogin").classList.add("hidden");
  loginForm.classList.remove("hidden");document.getElementById("showRegister").classList.remove("hidden");
});

loginForm.addEventListener("submit",async event=>{
  event.preventDefault();
  const data=Object.fromEntries(new FormData(loginForm));
  try{
    const result=await api("/auth/login",{method:"POST",body:JSON.stringify(data)});
    localStorage.setItem("rackpop_token",result.token);
    localStorage.setItem("rackpop_user",JSON.stringify(result.user));
    start(result.user);
  }catch(error){toast(error.message,"error");}
});

registerForm.addEventListener("submit",async event=>{
  event.preventDefault();
  try{
    await api("/auth/register",{method:"POST",body:JSON.stringify(Object.fromEntries(new FormData(registerForm)))});
    toast("Registrasi berhasil. Silakan masuk.");
    document.getElementById("showLogin").click();
  }catch(error){toast(error.message,"error");}
});

async function start(user){
  authScreen.classList.add("hidden");shell.classList.remove("hidden");
  document.getElementById("userBadge").textContent=`${user.name} • ${user.role}`;
  if(user.role==="Admin"){const mod=await import("./admin.js");mod.start();}
  else if(user.role==="Kasir"){const mod=await import("./kasir.js");mod.start();}
  else{const mod=await import("./tenant.js");mod.start();}
}

document.getElementById("logoutBtn").addEventListener("click",()=>{
  setDrawerOpen(false);
  localStorage.removeItem("rackpop_token");localStorage.removeItem("rackpop_user");
  shell.classList.add("hidden");authScreen.classList.remove("hidden");
});

const saved=localStorage.getItem("rackpop_user");
if(saved&&localStorage.getItem("rackpop_token")) start(JSON.parse(saved));
