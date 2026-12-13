document.querySelectorAll(".ff-rad-image-choice input[type=radio]").forEach(r=>r.addEventListener("change",()=>{const l=document.getElementById("ff-log");if(l)l.textContent="Radio="+r.value;}));
