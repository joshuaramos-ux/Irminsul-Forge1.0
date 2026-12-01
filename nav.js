(function () {
  if (document.querySelector(".mobile-bottom-nav")) return;
  var path = (location.pathname.split("/").pop() || "index.html").toLowerCase();
  var items = [
    { href: "index.html", label: "Home", match: ["", "index.html"], icon: '<path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/>' },
    { href: "character.html", label: "Roster", match: ["character.html"], icon: '<circle cx="12" cy="8" r="4"/><path d="M4 20c1.8-3.5 5-5 8-5s6.2 1.5 8 5"/>' },
    { href: "teams.html", label: "Teams", match: ["teams.html"], icon: '<circle cx="9" cy="8" r="3"/><circle cx="16" cy="9" r="2.5"/><path d="M3 19c1.4-3 3.8-4.2 6-4.2s4.6 1.2 6 4.2"/><path d="M15 15c2 .3 3.8 1.3 5 4"/>' },
    { href: "weapons.html", label: "Gear", match: ["weapons.html"], icon: '<path d="M14.5 4.5l5 5L9 20H4v-5L14.5 4.5z"/><path d="M12 7l5 5"/>' },
    { href: "builder.html", label: "Builder", match: ["builder.html", "solo.html"], icon: '<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>' },
    { href: "farm.html", label: "Farm", match: ["farm.html"], icon: '<path d="M12 2v4"/><path d="M12 18v4"/><path d="M4.9 4.9l2.8 2.8"/><path d="M16.3 16.3l2.8 2.8"/><circle cx="12" cy="12" r="4"/>' }
  ];
  var nav = document.createElement("nav");
  nav.className = "mobile-bottom-nav";
  nav.setAttribute("aria-label", "Mobile navigation");
  nav.innerHTML = items.map(function (it) {
    var active = it.match.indexOf(path) !== -1 ? ' class="active"' : "";
    return '<a href="' + it.href + '"' + active + '><svg viewBox="0 0 24 24" aria-hidden="true">' + it.icon + '</svg><span>' + it.label + '</span></a>';
  }).join("");
  document.body.appendChild(nav);
})();
