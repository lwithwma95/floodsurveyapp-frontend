import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import client from '../../api/client';
import SurveyDetail from '../../components/SurveyDetail';
import { helperText } from '../../styles/ui';

// Read-only detail view of a submitted survey — used from My Surveys. Unlike
// SurveyForm, nothing here is editable. The rendering itself lives in
// SurveyDetail so the admin Validation dialog shows the identical thing.
export default function SurveyView() {
  const { id } = useParams();
  const [survey, setSurvey] = useState(null);

  useEffect(() => {
    client.get(`/surveys/${id}/detail`).then((r) => setSurvey(r.data));
  }, [id]);

  if (!survey) return <div className={helperText}>Loading…</div>;

  return <SurveyDetail survey={survey} />;
}
