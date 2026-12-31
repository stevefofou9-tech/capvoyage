// ==========================================================================
// Résumé d'une version de voyage : ce qu'il faut pour choisir entre deux copies
// Module pur, partagé entre le serveur (historique) et l'interface (conflit).
// ==========================================================================
export function summarizeVersion(trip) {
  const days = trip.days || [];
  const expenses = trip.expenses || [];
  const lastExpense = expenses.map(e => e.date).filter(Boolean).sort().pop() || null;
  return {
    title: trip.title || 'Sans titre',
    updatedAt: trip.updatedAt || null,
    expenses: expenses.length,
    lastExpenseDate: lastExpense,
    activities: days.reduce((n, d) => n + (d.activities || []).length, 0) + (trip.ideas || []).length,
    todos: (trip.todos || []).length
  };
}
