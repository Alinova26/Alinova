import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./supabase-config.js";

const $ = id => document.getElementById(id);
const configured = SUPABASE_URL.startsWith("https://") && !SUPABASE_URL.includes("YOUR_") && SUPABASE_ANON_KEY && !SUPABASE_ANON_KEY.includes("YOUR_");
const setupNotice = $("setupNotice"), loginCard = $("loginCard"), dashboard = $("dashboard");
if (!configured) { setupNotice.hidden = false; } else {
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  let products = [], selectedFile = null;
  const money = n => new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN",maximumFractionDigits:2}).format(Number(n)||0);
  const safe = s => String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,55);

  async function refreshSession() {
    const {data:{session}} = await supabase.auth.getSession();
    loginCard.hidden = !!session; dashboard.hidden = !session;
    if (session) { $("signedInAs").textContent = session.user.email || ""; await loadProducts(); }
  }
  async function loadProducts() {
    $("adminProducts").innerHTML = "<p>Loading products…</p>";
    const {data,error} = await supabase.from("products").select("*").order("created_at",{ascending:false});
    if(error){$("adminProducts").innerHTML=`<p class="admin-message">Could not load products: ${safe(error.message)}</p>`;return;}
    products = data || [];
    $("adminProducts").innerHTML = products.length ? products.map(p=>`<article class="admin-product">
      <img src="${safe(p.image_url||"")}" alt="">
      <div class="admin-product-info"><strong>${safe(p.name)}</strong><small>${safe(p.category)} · ${money(p.price)}</small>
      <div class="admin-product-actions"><button type="button" data-edit="${p.id}">Edit</button><button type="button" class="danger" data-delete="${p.id}">Delete</button></div></div></article>`).join("") : "<p class='admin-message'>No products yet. Add your first product using the form.</p>";
  }
  async function uploadImage(file) {
    const ext = file.name.split(".").pop().toLowerCase();
    const path = `${Date.now()}-${crypto.randomUUID()}-${slug(file.name.replace(/\.[^.]+$/,""))}.${ext}`;
    const {error} = await supabase.storage.from("product-images").upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});
    if(error) throw error;
    const {data} = supabase.storage.from("product-images").getPublicUrl(path);
    return {url:data.publicUrl,path};
  }
  $("loginForm").addEventListener("submit",async e=>{
    e.preventDefault();$("loginMessage").textContent="Signing in…";
    const {error} = await supabase.auth.signInWithPassword({email:$("loginEmail").value.trim(),password:$("loginPassword").value});
    $("loginMessage").textContent = error ? error.message : "Signed in.";
    if(!error) await refreshSession();
  });
  $("logoutButton").addEventListener("click",async()=>{await supabase.auth.signOut();await refreshSession();});
  $("productImage").addEventListener("change",e=>{
    const file=e.target.files[0];selectedFile=file||null;
    if(!file){$("imagePreview").hidden=true;return;}
    if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024){$("formMessage").textContent="Choose a JPG, PNG or WebP image up to 5 MB.";e.target.value="";selectedFile=null;return;}
    $("previewImg").src=URL.createObjectURL(file);$("imagePreview").hidden=false;
  });
  $("productForm").addEventListener("submit",async e=>{
    e.preventDefault();const id=$("productId").value;const existing=products.find(p=>p.id===id);
    const name=$("productName").value.trim(),description=$("productDescription").value.trim(),price=Number($("productPrice").value),category=$("productCategory").value;
    if(!name||!description||!Number.isFinite(price)||price<0){$("formMessage").textContent="Please complete all required fields with a valid price.";return;}
    if(!existing&&!selectedFile){$("formMessage").textContent="Please select a product image.";return;}
    const save=$("saveButton");save.disabled=true;save.textContent="Saving…";$("formMessage").textContent="Uploading and saving product…";
    try{
      let image_url=existing?.image_url||null,image_path=existing?.image_path||null;
      if(selectedFile){const uploaded=await uploadImage(selectedFile);image_url=uploaded.url;image_path=uploaded.path;}
      const record={name,description,price,category,image_url,image_path};
      const result=existing?await supabase.from("products").update(record).eq("id",id):await supabase.from("products").insert(record);
      if(result.error)throw result.error;
      if(existing&&selectedFile&&existing.image_path)await supabase.storage.from("product-images").remove([existing.image_path]);
      $("formMessage").textContent=existing?"Product updated. It is now updated on the public Products page.":"Product published. It is now visible on the public Products page.";
      resetForm();await loadProducts();
    }catch(err){$("formMessage").textContent="Could not save product: "+err.message;}
    finally{save.disabled=false;save.textContent=$("productId").value?"Update product →":"Publish product →";}
  });
  function resetForm(){ $("productForm").reset();$("productId").value="";selectedFile=null;$("imagePreview").hidden=true;$("formTitle").textContent="Add a product";$("saveButton").textContent="Publish product →";$("cancelButton").hidden=true; }
  $("cancelButton").addEventListener("click",()=>{resetForm();$("formMessage").textContent="Edit cancelled.";});
  $("adminProducts").addEventListener("click",async e=>{
    const edit=e.target.dataset.edit,del=e.target.dataset.delete;
    if(edit){const p=products.find(x=>x.id===edit);if(!p)return;$("productId").value=p.id;$("productName").value=p.name;$("productPrice").value=p.price;$("productCategory").value=p.category;$("productDescription").value=p.description;$("formTitle").textContent="Edit product";$("saveButton").textContent="Update product →";$("cancelButton").hidden=false;$("formMessage").textContent="Leave image empty to keep the existing image.";window.scrollTo({top:0,behavior:"smooth"});}
    if(del){const p=products.find(x=>x.id===del);if(!p||!confirm(`Delete "${p.name}" from the public catalogue?`))return;
      const {error}=await supabase.from("products").delete().eq("id",del);
      if(error){$("formMessage").textContent="Could not delete product: "+error.message;return;}
      if(p.image_path)await supabase.storage.from("product-images").remove([p.image_path]);
      $("formMessage").textContent="Product deleted from the public catalogue.";await loadProducts();
    }
  });
  supabase.auth.onAuthStateChange(()=>{refreshSession();});
  refreshSession();
}
