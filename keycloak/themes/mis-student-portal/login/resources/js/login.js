const PROMO_VARIANTS = [
  {
    icon: "handshake.json",
    colors: "secondary:#de1641",
    title: "Your Partner In Tech Excellence",
    desc: "Elevate your workforce with industry-leading expertise, bridging the skills gap to prepare you for the future of technology."
  },
  {
    icon: "flat-promo.json",
    colors: "",
    title: "Empowering Next-Gen Leaders",
    desc: "Accelerate professional growth with cutting-edge corporate curricula designed to master emerging enterprise technologies."
  },
  {
    icon: "medal-ribbon.json",
    colors: "quaternary:#de1641",
    title: "World-Class Corporate Training",
    desc: "Trusted by leading enterprises worldwide to deliver impactful, measurable, and scalable talent transformation programs."
  }
];

const initializeLoginPage = () => {
  const slides = [...document.querySelectorAll("[data-promo-slide]")];
  let activeIndex = 0;
  let timer;

  const selectSlide = (selectedIndex) => {
    activeIndex = selectedIndex;
    const variant = PROMO_VARIANTS[selectedIndex] || PROMO_VARIANTS[0];

    slides.forEach((slide, index) => {
      const active = index === selectedIndex;
      slide.classList.toggle("is-active", active);
      slide.setAttribute("aria-pressed", String(active));
    });

    const promoCopy = document.querySelector(".promo-copy");
    const promoTitle = document.getElementById("promo-title");
    const promoDesc = document.getElementById("promo-desc");
    const promoLordIcon = document.getElementById("promo-lord-icon");

    if (promoCopy && promoTitle && promoDesc) {
      promoCopy.classList.add("is-transitioning");
      window.setTimeout(() => {
        promoTitle.textContent = variant.title;
        promoDesc.textContent = variant.desc;
        promoCopy.classList.remove("is-transitioning");
      }, 250);
    }

    if (promoLordIcon) {
      const currentSrc = promoLordIcon.getAttribute("src") || "";
      const baseDir = currentSrc.substring(0, currentSrc.lastIndexOf("/") + 1);
      const newSrc = baseDir + variant.icon;
      if (currentSrc !== newSrc) {
        promoLordIcon.setAttribute("src", newSrc);
      }
      if (variant.colors) {
        promoLordIcon.setAttribute("colors", variant.colors);
      } else {
        promoLordIcon.removeAttribute("colors");
      }
    }
  };

  const stopTimer = () => {
    window.clearInterval(timer);
  };

  const startTimer = () => {
    stopTimer();
    if (!document.hidden && slides.length > 1) {
      timer = window.setInterval(() => selectSlide((activeIndex + 1) % slides.length), 6000);
    }
  };

  slides.forEach((slide) => {
    slide.addEventListener("click", () => {
      selectSlide(Number(slide.dataset.promoSlide));
      startTimer();
    });
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopTimer();
    else startTimer();
  });
  startTimer();

  document.querySelectorAll("[data-password-toggle]").forEach((toggle) => {
    const password = document.getElementById(toggle.getAttribute("aria-controls"));
    if (!password) return;

    toggle.addEventListener("click", () => {
      const visible = password.type === "password";
      password.type = visible ? "text" : "password";
      toggle.setAttribute("aria-pressed", String(visible));
      toggle.setAttribute("aria-label", visible ? toggle.dataset.labelHide : toggle.dataset.labelShow);
      const icon = toggle.querySelector("lord-icon");
      if (icon) {
        icon.setAttribute(
          "colors",
          visible ? "primary:#de1641,secondary:#de1641" : "primary:#6b7280,secondary:#9ca3af"
        );
      }
    });
  });

  const fixLordIconAlignment = () => {
    document.querySelectorAll("lord-icon").forEach((el) => {
      if (el.shadowRoot && !el.shadowRoot.querySelector("style[data-align-fix]")) {
        const style = document.createElement("style");
        style.dataset.alignFix = "";
        style.textContent = `
          :host {
            display: inline-flex !important;
            align-items: center !important;
            justify-content: center !important;
            line-height: 0 !important;
            vertical-align: middle !important;
          }
          div {
            width: 100% !important;
            height: 100% !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            position: relative !important;
          }
          svg {
            top: 0 !important;
            left: 0 !important;
            width: 100% !important;
            height: 100% !important;
          }
        `;
        el.shadowRoot.appendChild(style);
      }
    });
  };

  fixLordIconAlignment();
  window.setTimeout(fixLordIconAlignment, 100);
  window.setTimeout(fixLordIconAlignment, 500);
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initializeLoginPage, { once: true });
} else {
  initializeLoginPage();
}
