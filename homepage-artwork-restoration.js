/* Approved artwork stays clean; the actual search controls remain in document flow below it. */
(()=>{"use strict";function restore(){
 const hero=document.querySelector("main > .hero"),wrap=hero?.querySelector(".hero-art-wrap"),img=wrap?.querySelector("img.approved-master-art"),form=hero?.querySelector("form#search.hero-live-search");
 if(!hero||!wrap||!img||!form){console.error("Everything Hub: hero or live search form missing.");return}
 if(wrap.dataset.approvedArtworkRestored==="true")return;
 img.src="https://everythinghub-search-engine-4x25f8.v2.appdeploy.ai/resources/everythinghub-approved-octopus.png";
 img.alt="Approved Everything Hub emerald octopus master artwork";
 img.loading="eager";img.decoding="async";
 form.classList.remove("artwork-live-search");
 wrap.querySelector("nav.artwork-category-hotspots")?.remove();
 if(form.parentElement!==hero)hero.insertBefore(form,wrap.nextSibling);
 wrap.dataset.approvedArtworkRestored="true";
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",restore,{once:true});else restore();
})();