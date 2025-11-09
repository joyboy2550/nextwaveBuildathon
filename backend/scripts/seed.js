import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Opportunity from '../src/models/Opportunity.js';

dotenv.config();

const mockOpportunities = [
  {
    title: 'Senior Full Stack Engineer - Remote',
    description:
      'We are looking for an experienced full stack engineer to join our growing team. You will work with React, Node.js, and modern cloud technologies. Must have 5+ years of experience.',
    type: 'job',
    company: 'TechCorp',
    location: 'Remote',
    remote: true,
    domain: 'software-engineering',
    salary: '$150,000 - $200,000',
    url: 'https://example.com/job1',
    source: 'linkedin',
    requirements: ['React', 'Node.js', 'PostgreSQL', 'AWS'],
    benefits: ['Health Insurance', 'Remote Work', 'Stock Options'],
  },
  {
    title: 'AI/ML Internship - Summer 2024',
    description:
      'Join our AI team for a 12-week paid internship focused on machine learning and data science. Work on real problems using Python, TensorFlow, and PyTorch. Great for students with ML background.',
    type: 'internship',
    company: 'DataAI Inc',
    location: 'San Francisco, CA',
    remote: false,
    domain: 'machine-learning',
    salary: '$30/hour',
    url: 'https://example.com/internship1',
    source: 'internshala',
    requirements: ['Python', 'Machine Learning', 'Statistics'],
    benefits: ['Mentorship', 'Free Meals', 'Relocation'],
  },
  {
    title: 'Global Hackathon 2024 - Build the Future',
    description:
      'Join thousands of developers worldwide for a 48-hour hackathon. Build innovative projects, win prizes up to $50,000, and network with top companies. All skill levels welcome!',
    type: 'hackathon',
    company: 'HackerEarth',
    location: 'Virtual',
    remote: true,
    domain: 'software-engineering',
    deadline: new Date('2024-12-31'),
    url: 'https://example.com/hackathon1',
    source: 'hackerearth',
    requirements: ['Programming skills', 'Team of 2-4'],
    benefits: ['Prize Pool', 'Networking', 'Certificates'],
  },
  {
    title: 'Data Science Specialist',
    description:
      'Looking for a data science specialist to analyze large datasets and build predictive models. Python, SQL, and analytics experience required. Join a fast-growing fintech startup.',
    type: 'job',
    company: 'FinTech Innovations',
    location: 'New York, NY',
    remote: true,
    domain: 'data-science',
    salary: '$120,000 - $160,000',
    url: 'https://example.com/job2',
    source: 'indeed',
    requirements: ['Python', 'SQL', 'Statistics', 'Tableau'],
    benefits: ['Flexible Hours', 'Professional Development'],
  },
  {
    title: 'Product Designer Internship',
    description:
      'Design internship at a creative agency. Work on real client projects, learn design thinking, and collaborate with senior designers. Perfect for design students.',
    type: 'internship',
    company: 'Creative Studios',
    location: 'Los Angeles, CA',
    remote: false,
    domain: 'design',
    salary: '$20/hour',
    url: 'https://example.com/internship2',
    source: 'manual',
    requirements: ['Figma', 'UI/UX Design', 'Portfolio'],
    benefits: ['Portfolio Building', 'Mentorship'],
  },
  {
    title: 'Backend Engineer - Node.js',
    description:
      'We need a backend engineer skilled in Node.js and microservices architecture. Work on scalable systems serving millions of users. Remote work available.',
    type: 'job',
    company: 'CloudScale',
    location: 'Remote',
    remote: true,
    domain: 'software-engineering',
    salary: '$130,000 - $170,000',
    url: 'https://example.com/job3',
    source: 'linkedin',
    requirements: ['Node.js', 'Docker', 'Kubernetes', 'MongoDB'],
    benefits: ['Equity', 'Learning Budget', 'Conference Attendance'],
  },
];

async function seedDatabase() {
  try {
    console.log('🌱 Seeding database...\n');

    const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/opportune-ai';
    await mongoose.connect(uri);

    // Clear existing opportunities
    await Opportunity.deleteMany({});
    console.log('✓ Cleared existing opportunities');

    // Insert mock data
    const created = await Opportunity.insertMany(mockOpportunities);
    console.log(`✓ Created ${created.length} opportunities\n`);

    console.log('Opportunities:');
    created.forEach((opp, i) => {
      console.log(`  ${i + 1}. ${opp.title} (${opp.type})`);
    });

    await mongoose.connection.close();
    console.log('\n✓ Database seeded successfully');
  } catch (error) {
    console.error('Error seeding database:', error);
    process.exit(1);
  }
}

seedDatabase();