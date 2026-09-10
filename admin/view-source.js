async function checkOwner() {
	const res = await fetch("/api/admin/session", { credentials: "include" });
	if(!res.ok) {
		window.location.href = "/admin/login.html";
		return false;
	}

	const data = await res.json();
	if(data.role !== "owner") {
		window.location.href = "/admin/";
		return false;
	}

	document.getElementById("loading").hidden = true;
	document.getElementById("viewer").hidden = false;
	return true;
}

document.getElementById("source-form").addEventListener("submit", async (event) => {
	event.preventDefault();

	const button = event.target.querySelector("button");
	const output = document.getElementById("source-output");
	const meta = document.getElementById("source-meta");
	button.disabled = true;
	button.textContent = "Fetching...";
	output.hidden = true;
	meta.hidden = true;

	try {
		const res = await fetch("/api/admin/view-source", {
			method: "POST",
			credentials: "include",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ url: document.getElementById("url").value.trim() })
		});
		const data = await res.json();
		if(!res.ok) throw new Error(data.error || "Could not fetch URL");

		meta.textContent = `${data.status} ${data.statusText} • ${data.url}${data.contentType ? ` • ${data.contentType}` : ""}`;
		output.textContent = data.body;
		meta.hidden = false;
		output.hidden = false;
	}
	catch(error) {
		meta.textContent = error.message;
		meta.hidden = false;
	}
	finally {
		button.disabled = false;
		button.textContent = "View Source";
	}
});

checkOwner();
