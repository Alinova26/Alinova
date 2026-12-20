import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./supabase-config.js";

const $ = id => document.getElementById(id);
const grid = $("productGrid"), empty = $("emptyState"), status = $("catalogueStatus");
const configured = SUPABASE_URL.startsWith("https://") && !SUPABASE_URL.includes("YOUR_") && SUPABASE_ANON_KEY && !SUPABASE_ANON_KEY.includes("YOUR_");
const money = value => new Intl.NumberFormat("en-NG", { style:"currency", currency:"NGN", maximumFractionDigits:2 }).format(Number(value)||0);
const safe = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let allProducts = [];

function render() {
  const q = $("productSearch").value.trim().toLowerCase();
  const category = $("categoryFilter").value;
  const shown = allProducts.filter(p =>
    (category === "all" || p.category === category) &&
    (`${p.name} ${p.description} ${p.category}`).toLowerCase().includes(q)
  );
  grid.innerHTML = shown.map(p => `<article class="product-card">
    <div class="product-image">${p.image_url ? `<img src="${safe(p.image_url)}" alt="${safe(p.name)}" loading="lazy">` : '<span class="product-placeholder">✚</span>'}</div>
    <div class="product-info"><span class="product-category">${safe(p.category)}</span><h3>${safe(p.name)}</h3>
    <p>${safe(p.description)}</p><div class="product-price">${money(p.price)}</div>
    <a class="product-enquire" href="https://wa.me/2347074124004?text=${encodeURIComponent("Hello Alinova, I would like to enquire about " + p.name + ".")}" target="_blank" rel="noopener">Enquire on WhatsApp ↗</a></div></article>`).join("");
  empty.hidden = shown.length !== 0;
  if (allProducts.length && shown.length === 0) {
    empty.querySelector("h3").textContent = "No matching products found.";
    empty.querySelector("p").textContent = "Try another search or category.";
  } else {
    empty.querySelector("h3").textContent = "No products are listed yet.";
    empty.querySelector("p").textContent = "New healthcare products will appear here soon. Contact us to ask about an item.";
  }
}
async function loadProducts() {
  if (!configured) {
    status.textContent = "The product catalogue is not connected yet. The site administrator needs to add the Supabase project details in supabase-config.js.";
    empty.hidden = false; return;
  }
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const { data, error } = await supabase.from("products").select("id,name,description,price,category,image_url,created_at").order("created_at", { ascending:false });
  if (error) {
    status.textContent = "Products could not be loaded. Please try again later.";
    console.error(error); empty.hidden = false; return;
  }
  allProducts = data || [];
  status.textContent = allProducts.length ? `${allProducts.length} product${allProducts.length === 1 ? "" : "s"} available` : "";
  render();
}
$("productSearch").addEventListener("input", render);
$("categoryFilter").addEventListener("change", render);
loadProducts();
