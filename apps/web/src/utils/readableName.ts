// How a policy check's name reads on screen. Many names arrive as upload file names, such as
// "Peninsular_Malaysia_Targeted_Diesel_Subsidy_Policy__BUDI_MADANI_.pdf": underscores, doubled
// separators and the file extension are for machines, so they read here as one plain title. The
// stored name is never changed.

/** Turns a stored policy check name into the title people read. */
export function readableName(name: string): string {
  const plain = name
    .replace(/\.(pdf|docx?|txt)$/i, '')
    .replace(/[_\s]+/g, ' ')
    .replace(/\s*-\s*-\s*/g, ' – ')
    .trim();
  return plain || name;
}
