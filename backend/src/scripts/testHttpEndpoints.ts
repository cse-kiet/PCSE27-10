async function testHttp() {
  const loginRes = await fetch('http://localhost:5000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'tomas.sauer.3421@curaone.health', password: 'password123' }),
  });
  const loginData = await loginRes.json() as any;
  const token = loginData.token || loginData.data?.token;
  if (!token) throw new Error('Login failed: ' + JSON.stringify(loginData));
  console.log('✅ Doctor JWT Authenticated successfully.');

  // Test Status
  const statusRes = await fetch('http://localhost:5000/api/rag/status/e4f1bd35-93ae-418b-b8cf-d39c3fbb069c', {
    headers: { 'Authorization': 'Bearer ' + token },
  });
  const statusData = await statusRes.json() as any;
  console.log('✅ GET /api/rag/status/e4f1bd35... returned:', statusData.status);
  console.log('   Total chunks:', statusData.data?.totalChunks, '| Authorized:', statusData.data?.authorizedChunks, '| Locked:', statusData.data?.lockedChunks);

  // Test Compare
  const compareRes = await fetch('http://localhost:5000/api/rag/compare', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
    body: JSON.stringify({ patientId: 'e4f1bd35-93ae-418b-b8cf-d39c3fbb069c', query: 'Hypertension treatment', k: 5 }),
  });
  const compareData = await compareRes.json() as any;
  console.log('✅ POST /api/rag/compare returned:', compareData.status);
  console.log('   Proposed Gated Leakage: BM25=' + compareData.data?.proposedGated?.bm25?.privacyLeakagePercent + '% Vector=' + compareData.data?.proposedGated?.vector?.privacyLeakagePercent + '% Hybrid=' + compareData.data?.proposedGated?.hybrid?.privacyLeakagePercent + '%');
  console.log('   Baseline Ungated Leakage: BM25=' + compareData.data?.baselineUngated?.bm25?.privacyLeakagePercent + '% Vector=' + compareData.data?.baselineUngated?.vector?.privacyLeakagePercent + '% Hybrid=' + compareData.data?.baselineUngated?.hybrid?.privacyLeakagePercent + '%');
  console.log('   Analysis Summary:', compareData.data?.analysis?.baselineLeakageRiskSummary);

  // Test Query
  const queryRes = await fetch('http://localhost:5000/api/rag/query', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
    body: JSON.stringify({ patientId: 'e4f1bd35-93ae-418b-b8cf-d39c3fbb069c', query: 'Hypertension medication', strategy: 'HYBRID', k: 5 }),
  });
  const queryData = await queryRes.json() as any;
  console.log('✅ POST /api/rag/query returned:', queryData.status);
  console.log('   Total Latency:', queryData.data?.totalLatencyMs + 'ms');
  console.log('   Citations count:', queryData.data?.citations?.length);
  console.log('   Answer preview:', queryData.data?.answer?.slice(0, 150) + '...');
}

testHttp().catch(console.error);
