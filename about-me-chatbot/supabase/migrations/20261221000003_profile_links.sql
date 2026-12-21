-- 노션 포트폴리오에 있던 sEMG 프로젝트와 GitHub·노션 링크를 챗봇 자료에 추가
insert into public.profile (section, title, content) values
('프로젝트', 'sEMG 피험자 분류 (2026, AI / 생체신호)',
 '손바닥 근전도(sEMG) 신호로 5명의 피험자를 구분하는 딥러닝 실험입니다. 테스트 정확도 93.06%를 기록했습니다. 사용 기술: Python, PyTorch. GitHub 저장소: https://github.com/dlwnsqja04/sEMGProject');

-- 연락처에 GitHub·노션 주소 추가 (임베딩은 다시 만들도록 비움)
update public.profile
set content = '프로젝트, 자동차, F1 이야기는 언제든 환영합니다. 이메일: wnsqja9240@cu.ac.kr. GitHub: https://github.com/dlwnsqja04. 노션 포트폴리오: https://app.notion.com/p/437fc3fd03a0815b8aa3c4bbc0f875e5. 각 프로젝트 카드를 누르면 노션의 상세 페이지로 이동합니다.',
    embedding = null
where section = '연락' and title = '연락처';

update public.profile
set content = content || ' GitHub 저장소: https://github.com/dlwnsqja04/F1_AI_Race_Engineer',
    embedding = null
where title like 'F1 AI 레이스 엔지니어%';

update public.profile
set content = replace(content, '실패가 언제, 왜 반복되는지 보는 프로젝트 6개를 했습니다.', '실패가 언제, 왜 반복되는지 보는 프로젝트 7개를 했습니다.'),
    embedding = null
where title = '프로젝트 개요';
