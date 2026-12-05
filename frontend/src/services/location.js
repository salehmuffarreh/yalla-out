// Ask the browser for the user's position.
// Resolves { lat, lng } or rejects with a friendly Error (with .code).
//
// Note: browsers only allow this on https:// pages or on localhost.
export function getCurrentPosition({ timeoutMs = 10000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(Object.assign(new Error("Your browser can't share your location."), { code: 'UNSUPPORTED' }))
      return
    }

    navigator.geolocation.getCurrentPosition(
      position => {
        resolve({
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6))
        })
      },
      error => {
        const messages = {
          1: 'Location permission was denied.',
          2: "Your location isn't available right now.",
          3: 'Finding your location took too long.'
        }
        reject(Object.assign(new Error(messages[error.code] || "Couldn't get your location."), {
          code: error.code === 1 ? 'DENIED' : 'UNAVAILABLE'
        }))
      },
      { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 5 * 60 * 1000 }
    )
  })
}
