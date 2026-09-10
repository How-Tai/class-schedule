let session = null;
let editingEventId = null;

async function api(url, options = {}) {
	const res = await fetch(url, {
		credentials: "include",
		...options,
		headers: {
			"Content-Type": "application/json",
			...(options.headers || {})
		}
	});

	let data = {};
	try {
		data = await res.json();
	}
	catch {}

	if(res.status === 401) {
		window.location.href = "/admin/login.html";
		throw new Error("Not authenticated");
	}

	if(!res.ok) throw new Error(data.error || "Request failed");
	return data;
}

function bangkokNow() {
	const parts = new Intl.DateTimeFormat("en-CA", {
		timeZone: "Asia/Bangkok",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		hourCycle: "h23"
	}).formatToParts(new Date());

	const values = {};
	for(const part of parts) values[part.type] = part.value;

	return {
		date: `${values.year}-${values.month}-${values.day}`,
		time: `${values.hour}:${values.minute}`
	};
}

function normalizeDate(value) {
	return String(value).slice(0, 10);
}

function normalizeTime(value) {
	return String(value).slice(0, 5);
}

function eventStatus(event) {
	const now = bangkokNow();
	const date = normalizeDate(event.event_date);
	const start = normalizeTime(event.start_time);
	const end = normalizeTime(event.end_time);

	if(date === now.date && start <= now.time && now.time < end) return "In action";
	if(date < now.date || (date === now.date && end <= now.time)) return "Ended";
	return "Scheduled";
}

function formatDate(date) {
	const [year, month, day] = normalizeDate(date).split("-");
	return `${day}/${month}/${year}`;
}

async function loadSession() {
	const data = await api("/api/admin/session", { method: "GET" });
	session = data;

	document.getElementById("welcome").textContent = `Logged in as ${data.username}`;
	document.getElementById("role").textContent = data.role;
	document.getElementById("hash-link").hidden = data.role !== "owner";
	document.getElementById("view-source-panel").hidden = data.role !== "owner";
}

async function loadAnnouncements() {
	const data = await api("/api/admin/announcements", { method: "GET" });
	const announcements = Array.isArray(data.announcements) ? data.announcements : [];
	const list = document.getElementById("announcement-list");
	list.innerHTML = "";
	document.getElementById("announcement-count").textContent = announcements.length;

	if(announcements.length === 0) {
		list.innerHTML = '<p class="empty">No announcements.</p>';
		return;
	}

	for(const item of announcements) {
		const card = document.createElement("article");
		card.className = "item-card";

		const content = document.createElement("div");
		const title = document.createElement("h3");
		const message = document.createElement("p");
		const meta = document.createElement("small");
		const del = document.createElement("button");

		title.textContent = String(item.title ?? "");
		message.textContent = String(item.message ?? "");
		meta.textContent = new Date(item.created_at).toLocaleString("en-GB", { timeZone: "Asia/Bangkok" });
		del.textContent = "Delete";
		del.className = "danger";
		del.type = "button";
		del.addEventListener("click", () => deleteAnnouncement(item.id));

		content.append(title, message, meta);
		card.append(content, del);
		list.appendChild(card);
	}
}

async function loadEvents() {
	const data = await api("/api/admin/events", { method: "GET" });
	const events = Array.isArray(data.events) ? data.events : [];
	const visible = events.filter(event => eventStatus(event) !== "Ended");
	const list = document.getElementById("event-list");
	list.innerHTML = "";
	document.getElementById("event-count").textContent = visible.length;

	if(visible.length === 0) {
		list.innerHTML = '<p class="empty">No active or upcoming overrides.</p>';
		return;
	}

	for(const event of visible) {
		const card = document.createElement("article");
		card.className = "item-card";

		const content = document.createElement("div");
		const heading = document.createElement("div");
		const title = document.createElement("h3");
		const badge = document.createElement("span");
		const details = document.createElement("p");
		const meta = document.createElement("small");
		const actions = document.createElement("div");
		const edit = document.createElement("button");
		const del = document.createElement("button");

		const status = eventStatus(event);
		title.textContent = String(event.title ?? "");
		badge.textContent = status;
		badge.className = status === "In action" ? "badge live" : "badge";
		heading.className = "item-heading";
		heading.append(title, badge);

		details.textContent = event.details || "No additional details";
		meta.textContent = `${formatDate(event.event_date)} • ${normalizeTime(event.start_time)}–${normalizeTime(event.end_time)}`;

		edit.textContent = "Edit";
		edit.type = "button";
		edit.addEventListener("click", () => beginEditEvent(event));

		del.textContent = "Delete";
		del.className = "danger";
		del.type = "button";
		del.addEventListener("click", () => deleteEvent(event.id));

		actions.className = "item-actions";
		actions.append(edit, del);

		content.append(heading, details, meta);
		card.append(content, actions);
		list.appendChild(card);
	}
}

function beginEditEvent(event) {
	editingEventId = event.id;

	document.getElementById("event-title").value = event.title || "";
	document.getElementById("event-details").value = event.details || "";
	document.getElementById("event-date").value = normalizeDate(event.event_date);
	document.getElementById("event-start").value = normalizeTime(event.start_time);
	document.getElementById("event-end").value = normalizeTime(event.end_time);
	document.getElementById("event-form-title").textContent = "Edit Schedule Override";
	document.getElementById("event-submit").textContent = "Save Changes";
	document.getElementById("event-cancel").hidden = false;
	document.getElementById("event-editor-panel").scrollIntoView({ behavior: "smooth", block: "start" });
	document.getElementById("event-title").focus({ preventScroll: true });
}

function cancelEditEvent() {
	editingEventId = null;
	document.getElementById("event-form").reset();
	document.getElementById("event-date").value = bangkokNow().date;
	document.getElementById("event-form-title").textContent = "New Schedule Override";
	document.getElementById("event-submit").textContent = "Create Override";
	document.getElementById("event-cancel").hidden = true;
}

async function deleteAnnouncement(id) {
	if(!confirm("Delete this announcement?")) return;

	try {
		await api(`/api/admin/announcements?id=${id}`, { method: "DELETE" });
		showMessage("Announcement deleted.");
		await loadAnnouncements();
	}
	catch(error) {
		showMessage(error.message, true);
	}
}

async function deleteEvent(id) {
	if(!confirm("Delete this schedule override?")) return;

	try {
		await api(`/api/admin/events?id=${id}`, { method: "DELETE" });
		if(editingEventId === id) cancelEditEvent();
		showMessage("Schedule override deleted.");
		await loadEvents();
	}
	catch(error) {
		showMessage(error.message, true);
	}
}

function showMessage(message, error = false) {
	const box = document.getElementById("message");
	box.textContent = message;
	box.className = error ? "message error" : "message success";
	box.hidden = false;
	setTimeout(() => box.hidden = true, 4000);
}

document.getElementById("view-source-form").addEventListener("submit", (event) => {
	event.preventDefault();
	if(!session || session.role !== "owner") return;

	const value = document.getElementById("view-source-url").value.trim();

	try {
		const url = new URL(value);
		if(url.protocol !== "http:" && url.protocol !== "https:") throw new Error();
		window.open(`view-source:${url.href}`, "_blank", "noopener,noreferrer");
	}
	catch {
		showMessage("Enter a valid HTTP or HTTPS URL.", true);
	}
});

document.getElementById("announcement-form").addEventListener("submit", async (event) => {
	event.preventDefault();

	const title = document.getElementById("announcement-title").value.trim();
	const message = document.getElementById("announcement-message").value.trim();

	try {
		await api("/api/admin/announcements", {
			method: "POST",
			body: JSON.stringify({ title, message })
		});

		event.target.reset();
		showMessage("Announcement published.");
		await loadAnnouncements();
	}
	catch(error) {
		showMessage(error.message, true);
	}
});

document.getElementById("event-form").addEventListener("submit", async (event) => {
	event.preventDefault();

	const title = document.getElementById("event-title").value.trim();
	const details = document.getElementById("event-details").value.trim();
	const eventDate = document.getElementById("event-date").value;
	const startTime = document.getElementById("event-start").value;
	const endTime = document.getElementById("event-end").value;

	try {
		if(editingEventId !== null) {
			await api(`/api/admin/events?id=${editingEventId}`, {
				method: "PUT",
				body: JSON.stringify({ title, details, eventDate, startTime, endTime })
			});

			showMessage("Schedule override updated.");
			cancelEditEvent();
		}
		else {
			await api("/api/admin/events", {
				method: "POST",
				body: JSON.stringify({ title, details, eventDate, startTime, endTime })
			});

			event.target.reset();
			document.getElementById("event-date").value = bangkokNow().date;
			showMessage("Schedule override created.");
		}

		await loadEvents();
	}
	catch(error) {
		showMessage(error.message, true);
	}
});

document.getElementById("event-cancel").addEventListener("click", cancelEditEvent);

document.getElementById("logout").addEventListener("click", async () => {
	await fetch("/api/admin/logout", { method: "POST", credentials: "include" });
	window.location.href = "/admin/login.html";
});

async function init() {
	try {
		await loadSession();
	}
	catch(error) {
		console.error(error);
		return;
	}

	document.getElementById("event-date").value = bangkokNow().date;
	document.getElementById("loading").hidden = true;
	document.getElementById("admin").hidden = false;

	const results = await Promise.allSettled([loadAnnouncements(), loadEvents()]);
	const failed = results.filter(result => result.status === "rejected");
	if(failed.length > 0) showMessage("Some dashboard data could not be loaded. Try refreshing.", true);
}

init();
setInterval(() => loadEvents().catch(() => {}), 10000);
setInterval(() => loadAnnouncements().catch(() => {}), 30000);
