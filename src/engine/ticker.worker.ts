// Tarayıcılar arka plandaki sekmenin zamanlayıcılarını saniyede bire düşürür ama worker'larınkini
// düşürmez. Bu worker yalnızca "vakit geçti" der; hesap ana iş parçacığında yapılır.
setInterval(() => postMessage(null), 1000 / 60);
export {};
