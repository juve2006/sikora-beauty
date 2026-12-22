// Before the browser leaves for monobank's page: it may keep this page in its memory and bring it back
// on «Back» as it was left, its button dead or its order unpaid. It is read again then, by the address
// it has by then.
export const readAgainOnBack = () =>
  window.addEventListener('pageshow', ({ persisted }) => {
    if (persisted) window.location.reload();
  });

export const toMono = (url: string) => {
  readAgainOnBack();
  window.location.assign(url);
};
