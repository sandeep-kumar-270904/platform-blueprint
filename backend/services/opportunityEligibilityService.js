function normalizeToken(value) {
  return String(value || '').trim().toLowerCase();
}

function collectStudentSkills(user, careerProfile) {
  const set = new Set();
  const addAll = (arr) => {
    if (!Array.isArray(arr)) return;
    for (const item of arr) {
      const name = typeof item === 'string' ? item : item?.skillName || item?.skill;
      if (name && normalizeToken(name)) set.add(normalizeToken(name));
    }
  };
  addAll(user?.skills);
  addAll(user?.verifiedSkills);
  addAll(careerProfile?.skills);
  addAll(careerProfile?.technicalSkills);
  return set;
}

/**
 * Evaluate eligibility and matching honestly using only permitted academic & career fields.
 * Never excludes students automatically when optional profile fields are missing,
 * and never claims official eligibility unless every stated criterion is verified.
 */
function evaluateOpportunityEligibility(opportunity, user, careerProfile) {
  const requiredSkills = [
    ...(opportunity?.requiredSkills || []),
    ...(opportunity?.skills || [])
  ].filter(Boolean);
  const dedupRequiredSkills = Array.from(new Map(requiredSkills.map((s) => [normalizeToken(s), s])).values());

  const studentSkillSet = collectStudentSkills(user, careerProfile);
  const matchingSkills = [];
  const missingSkills = [];

  for (const sk of dedupRequiredSkills) {
    if (studentSkillSet.has(normalizeToken(sk))) {
      matchingSkills.push(sk);
    } else {
      missingSkills.push(sk);
    }
  }

  const eligibility = opportunity?.eligibility || {};
  const allowedDepartments = Array.isArray(eligibility.departments)
    ? eligibility.departments.filter(Boolean)
    : Array.isArray(opportunity?.eligibleDepartments)
      ? opportunity.eligibleDepartments.filter(Boolean)
      : [];
  const allowedYears = Array.isArray(eligibility.academicYears)
    ? eligibility.academicYears.filter(Boolean)
    : Array.isArray(opportunity?.eligibleAcademicYears)
      ? opportunity.eligibleAcademicYears.filter(Boolean)
      : [];
  const minCgpa = typeof eligibility.minCgpa === 'number'
    ? eligibility.minCgpa
    : typeof opportunity?.minCgpa === 'number'
      ? opportunity.minCgpa
      : null;
  const maxBacklogs = typeof eligibility.maxBacklogs === 'number'
    ? eligibility.maxBacklogs
    : typeof opportunity?.maxBacklogs === 'number'
      ? opportunity.maxBacklogs
      : null;

  const studentDept = careerProfile?.department || user?.department || '';
  const studentYear = careerProfile?.academicYear || (user?.graduation_year ? String(user.graduation_year) : '');
  const studentCgpa = typeof careerProfile?.cgpa === 'number' ? careerProfile.cgpa : null;
  const studentBacklogs = typeof careerProfile?.backlogsCount === 'number' ? careerProfile.backlogsCount : null;

  const missingProfileFields = [];
  const criteriaBreakdown = [];
  let hardMismatch = false;

  if (allowedDepartments.length > 0) {
    if (!studentDept) {
      missingProfileFields.push('department');
      criteriaBreakdown.push({ criterion: 'Department', status: 'unknown', detail: `Requires: ${allowedDepartments.join(', ')}` });
    } else {
      const deptMatch = allowedDepartments.some((d) => normalizeToken(d) === normalizeToken(studentDept));
      if (!deptMatch) {
        hardMismatch = true;
        criteriaBreakdown.push({ criterion: 'Department', status: 'failed', detail: `Your department (${studentDept}) is not in: ${allowedDepartments.join(', ')}` });
      } else {
        criteriaBreakdown.push({ criterion: 'Department', status: 'met', detail: `Matches (${studentDept})` });
      }
    }
  }

  if (allowedYears.length > 0) {
    if (!studentYear) {
      missingProfileFields.push('academicYear');
      criteriaBreakdown.push({ criterion: 'Academic Year', status: 'unknown', detail: `Eligible batches/years: ${allowedYears.join(', ')}` });
    } else {
      const yearMatch = allowedYears.some((y) => normalizeToken(y) === normalizeToken(studentYear));
      if (!yearMatch) {
        hardMismatch = true;
        criteriaBreakdown.push({ criterion: 'Academic Year', status: 'failed', detail: `Your batch/year (${studentYear}) does not match: ${allowedYears.join(', ')}` });
      } else {
        criteriaBreakdown.push({ criterion: 'Academic Year', status: 'met', detail: `Matches (${studentYear})` });
      }
    }
  }

  if (minCgpa !== null) {
    if (studentCgpa === null) {
      missingProfileFields.push('cgpa');
      criteriaBreakdown.push({ criterion: 'Minimum CGPA', status: 'unknown', detail: `Requires >= ${minCgpa}` });
    } else if (studentCgpa < minCgpa) {
      hardMismatch = true;
      criteriaBreakdown.push({ criterion: 'Minimum CGPA', status: 'failed', detail: `Your CGPA (${studentCgpa}) is below ${minCgpa}` });
    } else {
      criteriaBreakdown.push({ criterion: 'Minimum CGPA', status: 'met', detail: `Meets >= ${minCgpa}` });
    }
  }

  if (maxBacklogs !== null) {
    if (studentBacklogs === null) {
      missingProfileFields.push('backlogsCount');
      criteriaBreakdown.push({ criterion: 'Backlogs', status: 'unknown', detail: `Max allowed: ${maxBacklogs}` });
    } else if (studentBacklogs > maxBacklogs) {
      hardMismatch = true;
      criteriaBreakdown.push({ criterion: 'Backlogs', status: 'failed', detail: `Your active backlogs (${studentBacklogs}) exceed limit (${maxBacklogs})` });
    } else {
      criteriaBreakdown.push({ criterion: 'Backlogs', status: 'met', detail: `Within limit (<= ${maxBacklogs})` });
    }
  }

  const reasons = [];
  if (matchingSkills.length > 0) {
    reasons.push(`Matches ${matchingSkills.length} listed skill${matchingSkills.length > 1 ? 's' : ''}: ${matchingSkills.slice(0, 4).join(', ')}`);
  }

  const preferredRoles = (careerProfile?.preferredRoles || []).concat(user?.careerGoal?.targetRole ? [user.careerGoal.targetRole] : []);
  if (opportunity?.title && preferredRoles.some((r) => r && normalizeToken(opportunity.title).includes(normalizeToken(r)))) {
    reasons.push('Aligns with your preferred role');
  }
  const preferredLocations = careerProfile?.preferredLocations || [];
  if (opportunity?.location && preferredLocations.some((l) => l && normalizeToken(opportunity.location).includes(normalizeToken(l)))) {
    reasons.push(`Matches preferred location (${opportunity.location})`);
  }

  let state = 'possibly_eligible';
  if (hardMismatch) {
    state = 'not_eligible';
  } else if (missingProfileFields.length > 0) {
    state = 'insufficient_profile';
  } else if (
    (criteriaBreakdown.length > 0 && criteriaBreakdown.every((c) => c.status === 'met') && missingSkills.length === 0) ||
    (criteriaBreakdown.length === 0 && dedupRequiredSkills.length > 0 && missingSkills.length === 0)
  ) {
    state = 'appears_eligible';
  } else if (criteriaBreakdown.length > 0 && criteriaBreakdown.every((c) => c.status === 'met')) {
    state = missingSkills.length > 0 ? 'possibly_eligible' : 'appears_eligible';
  } else if (studentSkillSet.size === 0 && !studentDept && !studentYear) {
    state = 'insufficient_profile';
    missingProfileFields.push('skills');
  }

  const score =
    (hardMismatch ? -100 : 0) +
    matchingSkills.length * 15 -
    missingSkills.length * 4 +
    (state === 'appears_eligible' ? 20 : state === 'possibly_eligible' ? 8 : 0) +
    (reasons.length * 6);

  return {
    state,
    label:
      state === 'appears_eligible'
        ? 'Appears Eligible'
        : state === 'possibly_eligible'
          ? 'Possibly Eligible'
          : state === 'not_eligible'
            ? 'Not Eligible (Based on Available Profile)'
            : 'Insufficient Profile Information',
    matchingSkills,
    missingSkills,
    missingProfileFields: Array.from(new Set(missingProfileFields)),
    criteriaBreakdown,
    reasons,
    matchScore: score
  };
}

module.exports = {
  evaluateOpportunityEligibility,
  collectStudentSkills
};
