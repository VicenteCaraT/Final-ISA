const baseUrl = process.env.KIBANA_URL ?? 'http://localhost:5601';
const response = await fetch(`${baseUrl}/api/data_views/data_view`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'kbn-xsrf': 'true' },
  body: JSON.stringify({
    data_view: { id: 'final-isa-logs', title: 'final-isa-*', name: 'Final ISA', timeFieldName: '@timestamp' },
    override: true,
  }),
});

if (!response.ok) throw new Error(`Kibana ${response.status}: ${await response.text()}`);
console.log(`Vista Final ISA lista en ${baseUrl}/app/discover`);
