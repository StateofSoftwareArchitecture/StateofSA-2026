(() => {
	const CONSENT_KEY = 'stateofsa.analytics-consent.v1';
	const CONSENT_VERSION = 1;
	const CONSENT_EVENT = 'stateofsa:analytics-consent';
	const GTM_SCRIPT_ID = 'stateofsa-google-tag-manager';
	const GTM_URL = 'https://www.googletagmanager.com/gtm.js?id=GTM-TMBN4S6K';

	function hasGrantedConsent() {
		try {
			const raw = window.localStorage?.getItem(CONSENT_KEY);
			if (!raw) return false;

			const parsed = JSON.parse(raw);
			return parsed?.version === CONSENT_VERSION && parsed.choice === 'granted';
		} catch {
			return false;
		}
	}

	function loadGoogleTagManager() {
		if (document.getElementById(GTM_SCRIPT_ID)) return;

		window.dataLayer = window.dataLayer || [];
		function gtag(){dataLayer.push(arguments);}
		gtag('js', new Date());

		const script = document.createElement('script');
		script.id = GTM_SCRIPT_ID;
		script.async = true;
		script.src = GTM_URL;
		document.head.appendChild(script);
	}

	if (hasGrantedConsent()) loadGoogleTagManager();

	window.addEventListener(CONSENT_EVENT, (event) => {
		if (event instanceof CustomEvent && event.detail?.choice === 'granted') {
			loadGoogleTagManager();
		}
	});
})();
