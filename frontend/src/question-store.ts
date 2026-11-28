// Liste → ayrıntı geçişinde seçilen soruyu taşır (tekil GET ucu yok; ayrıntı ekranı listedeki kaydı kullanır).
let current: any = null;
let changed = false;
export const setQuestion = (q: any) => {
  current = q;
};
export const getQuestion = (id: string) => (current && String(current.id) === String(id) ? current : null);
// Cevap sonrası liste odaklanınca yenilensin.
export const markQuestionsChanged = () => {
  changed = true;
};
export const takeQuestionsChanged = () => {
  const c = changed;
  changed = false;
  return c;
};
