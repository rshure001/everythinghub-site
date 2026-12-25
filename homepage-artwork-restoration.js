/* Everything Hub — exact approved artwork + existing live search controls. */
(()=>{"use strict";
const ART="https://everythinghub-search-engine-4x25f8.v2.appdeploy.ai/resources/everythinghub-approved-octopus.png";
const MODES=[["Web","web"],["News","news"],["Images","images"],["Videos","videos"],["Shopping","shopping"],["Places","places"],["Business","business"],["Research","research"]];
function restore(){
 const hero=document.querySelector("main > .hero"),wrap=hero?.querySelector(".hero-art-wrap"),img=wrap?.querySelector("img.approved-master-art"),form=hero?.querySelector("form#search.hero-live-search");
 if(!hero||!wrap||!img||!form){console.error("Everything Hub: expected hero artwork and existing search form missing.");return}
 if(wrap.dataset.approvedArtworkRestored==="true")return;
 img.src=ART;img.alt="Approved Everything Hub octopus artwork with search, eight categories and Earth";img.loading="eager";img.decoding="async";img.referrerPolicy="no-referrer";
 img.addEventListener("error",()=>console.error("Everything Hub: approved master asset did not load; no substitute selected."),{once:true});
 form.classList.add("artwork-live-search");form.removeAttribute("style");wrap.appendChild(form);
 let nav=wrap.querySelector("nav.artwork-category-hotspots");
 if(!nav){nav=document.createElement("nav");nav.className="artwork-category-hotspots";nav.setAttribute("aria-label","Search categories");
 for(const [label,mode] of MODES){const b=document.createElement("button");b.type="button";b.setAttribute("aria-label",label);b.title=label;b.dataset.mode=mode;b.addEventListener("click",()=>{const existing=document.querySelector('.eh-modebar .eh-mode[data-mode="'+mode+'"]');if(existing){existing.click();return}const u=new URL(location.href);u.searchParams.set("mode",mode);location.assign(u.toString())});nav.appendChild(b)}wrap.appendChild(nav)}
 wrap.dataset.approvedArtworkRestored="true";
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",restore,{once:true});else restore();
})();