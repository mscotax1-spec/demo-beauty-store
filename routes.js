// Both interfaces use this same index.html file, so local demo records are shared.
(() => {
  const isAdmin = () => location.hash === "#admin";
  window.DEMO_ADMIN_ROUTE = isAdmin();
  if (window.DEMO_ADMIN_ROUTE) {
    const template = document.getElementById("admin-template");
    const adminBody = template.content.cloneNode(true);
    document.body.replaceChildren(adminBody);
    document.body.classList.add("admin");
    document.title = "DEMO Beauty | Store Admin";
  }
  // Other storefront hash routes (shop, category, track) do not reload.
  window.addEventListener("hashchange", () => {
    if (isAdmin() !== window.DEMO_ADMIN_ROUTE) location.reload();
  });
})();
