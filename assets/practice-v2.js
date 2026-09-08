(function(){
  'use strict';
  const rows=[
    ['class-1','1.1','What is the range of f(x) = |x| − 4?',['y ≥ −4','y ≥ 4','All real numbers','y ≤ −4'],0,'Absolute value has minimum 0, so subtracting 4 gives a minimum output of −4.'],
    ['class-1','1.1','Which parent function has a vertex and a V-shaped graph?',['f(x) = x²','f(x) = |x|','f(x) = x','f(x) = √x'],1,'The absolute value function has two linear branches meeting at the origin.'],
    ['class-1','1.2','How does g(x) = −2|x − 3| + 1 compare with |x|?',['Left 3, up 1','Right 3, up 1, reflected vertically and stretched by 2','Right 1, up 3','Right 3, down 1, compressed by 2'],1,'x − 3 moves the vertex right 3; +1 moves it up 1. The −2 reflects across the x-axis and doubles distances from it.'],
    ['class-1','1.2','For g(x) = f(x + 5), which point replaces (2, 7) on f?',[ '(7, 7)','(2, 12)','(−3, 7)','(2, 2)'],2,'To keep the input to f equal to 2, solve x + 5 = 2. Thus x = −3 and the output stays 7.'],
    ['class-1','1.3','A club charges $12 to join and $4 per visit. Which model gives the total for v visits?',['C = 12v + 4','C = 4v + 12','C = 16v','C = 4v − 12'],1,'The fixed initial cost is 12; each visit adds 4. The slope is 4 dollars per visit.'],
    ['class-1','1.3','A model passes through (2, 18) and (5, 30). What does its slope equal?',['6','12','4','3'],2,'The change in output is 30 − 18 = 12 over an input change of 5 − 2 = 3. The slope is 12/3 = 4.'],
    ['class-1','1.4','Solve |x − 2| < 3.',['x < −1 or x > 5','−1 < x < 5','−5 < x < 1','x < 5'],1,'The distance from 2 is less than 3: −3 < x − 2 < 3. Add 2 throughout.'],
    ['class-1','1.4','Solve |2x + 1| ≥ 5.',['−3 ≤ x ≤ 2','x ≥ 2 only','x ≤ −3 or x ≥ 2','x ≤ −2 or x ≥ 3'],2,'Split into 2x + 1 ≤ −5 or 2x + 1 ≥ 5. The endpoints are included because the inequality allows equality.'],
    ['class-1','1.5','Where is the vertex of f(x) = 3|x + 2| − 7?',['(2, −7)','(−2, −7)','(−7, −2)','(−2, 7)'],1,'The absolute value is smallest when x + 2 = 0, at x = −2. Then f(x) = −7.'],
    ['class-1','1.5','How many solutions does |x − 4| + 2 = 1 have?',['Zero','One','Two','Infinitely many'],0,'Subtract 2 to get |x − 4| = −1. Absolute value cannot be negative.'],
    ['class-1','1.6','f(x) = x + 1 for x < 2, and f(x) = 3x for x ≥ 2. Find f(2).',['3','6','2','Undefined'],1,'Use the branch whose condition includes 2: x ≥ 2. This gives 3(2) = 6.'],
    ['class-1','1.6','g(x) = −x for x ≤ 0, and x² for x > 0. Find g(−3).',['9','−9','3','−3'],2,'Since −3 ≤ 0, use −x. Therefore g(−3) = −(−3) = 3.'],
    ['2',null,'What is the vertex of y = (x − 4)² − 9?',['(−4, −9)','(4, −9)','(4, 9)','(−9, 4)'],1,'Vertex form is y = a(x − h)² + k. Here h = 4 and k = −9.'],
    ['3',null,'Solve x² + 9 = 0 over the complex numbers.',['x = ±3','No complex solutions','x = ±3i','x = 9i'],2,'x² = −9. Since i² = −1, both 3i and −3i square to −9.'],
    ['4',null,'What is the remainder when x³ − 2x + 5 is divided by x − 2?',['9','5','1','0'],0,'The remainder theorem gives f(2) = 8 − 4 + 5 = 9.'],
    ['5',null,'Solve √(x + 5) = x − 1.',['x = −1 or 4','x = 4 only','x = −1 only','No solution'],1,'Squaring gives x + 5 = x² − 2x + 1, so (x − 4)(x + 1) = 0. The original right side must be nonnegative; −1 is extraneous.'],
    ['6',null,'If 2ˣ = 7, which expression equals x?',['log₂ 7','log₇ 2','7/2','2⁷'],0,'A logarithm asks for the exponent: log₂ 7 is the exponent on 2 that gives 7.'],
    ['7',null,'Simplify (x² − 9)/(x − 3), retaining its domain restriction.',['x + 3, all real x','x − 3, x ≠ 3','x + 3, x ≠ 3','x − 3, x ≠ −3'],2,'Factor the numerator as (x − 3)(x + 3). Cancel only where x − 3 is nonzero; the original expression is undefined at 3.'],
    ['8',null,'Two independent events have probabilities 0.4 and 0.5. What is P(A and B)?',['0.9','0.2','0.1','0.45'],1,'For independent events, multiply the probabilities: 0.4 × 0.5 = 0.2.'],
    ['9',null,'An arithmetic sequence begins 7, 11, 15. What is a₁₀?',['40','43','47','70'],1,'The common difference is 4. a₁₀ = 7 + (10 − 1)4 = 43.'],
    ['10',null,'A is 2 × 3 and B is 3 × 4. What is the size of AB?',['3 × 3','2 × 4','4 × 2','The product is undefined'],1,'The inner dimensions match (3). The result uses the outer dimensions: 2 rows and 4 columns.']
  ];
  const course=STUDYSPACE_LEARNING.course('algebra2');
  rows.forEach(([unitId,topic,prompt,choices,answer,explanation],i)=>{
    const unit=course.units.find(x=>x.id===unitId),lesson=unit?.lessons.find(x=>x.topic===topic)||unit?.lessons[0];if(!lesson)return;
    (lesson.originalQuestions||=[]).push({id:`v2-algebra-${i+1}`,subject:course.id,unit:unit.id,topic:lesson.topic,prompt,choices,answer,explanation,concept:lesson.title,difficulty:i%2?'standard':'easy',skill:'mathematical reasoning',frameworkTags:lesson.standardTags||[],prerequisiteTags:lesson.dependsOn||[],version:1,provenance:'studyspace-original'});
  });
})();
