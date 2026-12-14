document.querySelectorAll(".ff-rad-card input[type=radio]").forEach(r=>r.addEventListener("change",()=>{const l=document.getElementById("ff-log");if(l)l.textContent="Radio="+r.value;}));
