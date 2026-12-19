/**
 * Code Execution Service
 *
 * Node.js `vm` is NOT a security boundary for untrusted code.
 * Automated execution is disabled until an isolated sandbox runner
 * (e.g., ephemeral microVM / container runner with cgroups, seccomp, and no network)
 * is integrated.
 */

function getExecutionCapability() {
  return {
    available: false,
    mode: 'disabled',
    reason: 'Isolated sandboxed code execution is currently unavailable in this environment.'
  };
}

const executeCode = (code, testCases = []) => {
  if (!Array.isArray(testCases) || testCases.length === 0) {
    return {
      executed: false,
      status: 'unavailable_empty_test_cases',
      message: 'No valid test cases defined and sandboxed code execution is disabled.',
      totalTestCases: 0,
      testCasesPassed: 0,
      results: []
    };
  }

  return {
    executed: false,
    status: 'unavailable',
    message: getExecutionCapability().reason,
    totalTestCases: testCases.length,
    testCasesPassed: 0,
    results: []
  };
};

module.exports = {
  executeCode,
  getExecutionCapability
};
