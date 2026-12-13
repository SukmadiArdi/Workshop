const sample = [
  ['Alya Putri', 'Desain', 'Product Designer', 'Tetap'],
  ['Bima Pratama', 'Teknologi', 'Backend Engineer', 'Tetap'],
  ['Citra Maharani', 'Pemasaran', 'Content Strategist', 'Kontrak'],
  ['Dimas Saputra', 'Operasional', 'Operations Lead', 'Tetap'],
  ['Farah Nabila', 'SDM', 'HR Specialist', 'Tetap'],
  ['Gilang Ramadhan', 'Teknologi', 'Frontend Engineer', 'Kontrak'],
  ['Indah Permata', 'Keuangan', 'Finance Officer', 'Tetap'],
  ['Kevin Wijaya', 'Desain', 'Visual Designer', 'Magang'],
  ['Maya Lestari', 'Pemasaran', 'Marketing Lead', 'Tetap'],
  ['Naufal Hakim', 'Teknologi', 'QA Engineer', 'Tetap'],
  ['Rani Wulandari', 'Operasional', 'Office Coordinator', 'Kontrak'],
  ['Salsa Anindya', 'SDM', 'HR Intern', 'Magang']
];

export function sampleEmployees() {
  return sample.map(([name, department, role, employment], index) => ({
    name, department, role, employment,
    email: name.toLowerCase().replaceAll(' ', '.') + '@example.com',
    joined: '2025-' + String(index + 1).padStart(2, '0') + '-03'
  }));
}
