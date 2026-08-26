export function deriveEgyptianNationalIdData(nationalId: string) {
  if (!/^[0-9]{14}$/.test(nationalId)) return {};
  const century = nationalId[0] === '3' ? 2000 : 1900;
  const year = century + Number(nationalId.slice(1, 3));
  const month = Number(nationalId.slice(3, 5));
  const day = Number(nationalId.slice(5, 7));
  const genderCode = Number(nationalId[12]);
  const birthDate = month >= 1 && month <= 12 && day >= 1 && day <= 31
    ? `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    : '';
  const age = birthDate ? Math.max(0, new Date().getFullYear() - year) : 0;
  return {
    birthDate,
    age,
    gender: genderCode % 2 === 0 ? 'أنثى' : 'ذكر'
  };
}
