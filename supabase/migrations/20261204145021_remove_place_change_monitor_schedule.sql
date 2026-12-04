-- 새 환경에서도 장소 변경 자동 검토 스케줄을 제거한다.
select cron.unschedule(jobid)
from cron.job
where jobname = 'scan-place-changes-for-review';
