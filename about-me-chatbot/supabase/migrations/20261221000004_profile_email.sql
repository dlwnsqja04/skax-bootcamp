-- 연락 이메일 변경: wnsqja9240@cu.ac.kr → dlwnsqja9240@naver.com (임베딩은 다시 만들도록 비움)
update public.profile
set content = replace(content, 'wnsqja9240@cu.ac.kr', 'dlwnsqja9240@naver.com'),
    embedding = null
where content like '%wnsqja9240@cu.ac.kr%';
