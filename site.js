(function () {
  var status = document.querySelector("[data-copy-status]");

  function announce(message) {
    if (status) status.textContent = message;
  }

  function fallbackCopy(text) {
    var area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "0";
    area.style.left = "0";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.focus();
    area.select();
    var ok = document.execCommand("copy");
    document.body.removeChild(area);
    if (!ok) throw new Error("copy failed");
  }

  document.addEventListener("click", function (event) {
    var button = event.target.closest("[data-copy]");
    if (!button) return;
    var text = button.getAttribute("data-copy");
    var label = button.getAttribute("data-copy-label") || "Value";
    var original = button.textContent;

    function done() {
      button.textContent = "Copied";
      announce(label + " copied.");
      window.setTimeout(function () {
        button.textContent = original;
      }, 1600);
    }

    function fail() {
      button.textContent = "Copy failed";
      announce("Could not copy " + label + ".");
      window.setTimeout(function () {
        button.textContent = original;
      }, 1600);
    }

    try {
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(done).catch(function () {
          try {
            fallbackCopy(text);
            done();
          } catch (error) {
            fail();
          }
        });
      } else {
        fallbackCopy(text);
        done();
      }
    } catch (error) {
      fail();
    }
  });
})();
