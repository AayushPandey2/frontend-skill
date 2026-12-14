document.querySelectorAll(".ff-rad-high-contrast input[type=radio]").forEach(r=>r.addEventListener("change",()=>{const l=document.getElementById("ff-log");if(l)l.textContent="Radio="+r.value;}));
