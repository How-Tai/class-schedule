const dns = require("dns").promises;
const net = require("net");
const { getAdminSession } = require("../../lib/adminAuth");

function isPrivateIp(address) {
	if(net.isIPv4(address)) {
		const p = address.split(".").map(Number);
		return p[0] === 10 || p[0] === 127 || p[0] === 0 || (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168);
	}

	if(net.isIPv6(address)) {
		const value = address.toLowerCase();
		return value === "::1" || value === "::" || value.startsWith("fc") || value.startsWith("fd") || value.startsWith("fe8") || value.startsWith("fe9") || value.startsWith("fea") || value.startsWith("feb");
	}

	return true;
}

async function validateUrl(value) {
	const url = new URL(value);
	if(url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Only HTTP and HTTPS URLs are allowed");
	if(url.username || url.password) throw new Error("URLs containing credentials are not allowed");

	const addresses = await dns.lookup(url.hostname, { all: true });
	if(addresses.length === 0 || addresses.some(item => isPrivateIp(item.address))) throw new Error("Private or local addresses are not allowed");
	return url;
}

module.exports = async function handler(req, res) {
	if(req.method !== "POST") {
		res.setHeader("Allow", "POST");
		return res.status(405).json({ error: "Method not allowed" });
	}

	const session = getAdminSession(req);
	if(!session) return res.status(401).json({ error: "Not authenticated" });
	if(session.role !== "owner") return res.status(403).json({ error: "Owner access required" });

	try {
		let url = await validateUrl(String(req.body?.url || "").trim());
		let response;

		for(let redirects = 0; redirects <= 10; ++redirects) {
			response = await fetch(url, {
				method: "GET",
				redirect: "manual",
				headers: { "User-Agent": "Mozilla/5.0 ClassScheduleViewSource/1.0" }
			});

			if(response.status < 300 || response.status >= 400 || !response.headers.get("location")) break;
			if(redirects === 10) throw new Error("Too many redirects");
			url = await validateUrl(new URL(response.headers.get("location"), url).href);
		}

		const body = await response.text();
		return res.status(200).json({
			url: url.href,
			status: response.status,
			statusText: response.statusText,
			contentType: response.headers.get("content-type") || "",
			body
		});
	}
	catch(error) {
		return res.status(400).json({ error: error.message || "Could not fetch URL" });
	}
};
