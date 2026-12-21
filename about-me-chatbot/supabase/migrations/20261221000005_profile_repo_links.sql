-- 프로젝트별 공개 GitHub 저장소 반영 (F1 저장소는 비공개라 링크 제거)
update public.profile
set content = replace(content, ' GitHub 저장소: https://github.com/dlwnsqja04/F1_AI_Race_Engineer', ''),
    embedding = null
where title like 'F1 AI 레이스 엔지니어%';

update public.profile
set content = content || ' GitHub 저장소: 앱 https://github.com/dlwnsqja04/AI_Vehicle , OCR 모델 https://github.com/dlwnsqja04/AI_Vehicle_OCR',
    embedding = null
where title like 'OCR 기반 번호판 인식 시스템%';

update public.profile
set content = content || ' 이전 YOLOv8 버전의 GitHub 저장소: https://github.com/dlwnsqja04/Concrete-Defect-Segmentation',
    embedding = null
where title like '건설 구조물 균열%';
